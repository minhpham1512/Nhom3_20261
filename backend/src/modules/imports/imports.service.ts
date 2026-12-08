import ExcelJS from "exceljs";
import type { z } from "zod";
import { prisma } from "../../lib/db.js";
import { AppError } from "../../lib/errors.js";
import { dateString } from "../../lib/schemas.js";
import {
  apartmentCode,
  areaM2,
  fullName,
  gender,
  identityNumber,
  relationshipToHead,
} from "../households/households.schema.js";
import {
  HEAD_RELATIONSHIP,
  checkPerson,
  createHousehold,
  createMember,
  fieldError,
} from "../households/households.service.js";
import {
  IMPORT_COLUMNS,
  MAX_IMPORT_ROWS,
  REQUIRED_COLUMNS,
  headerKey,
  type ImportColumn,
} from "./import-template.js";

type Gender = z.infer<typeof gender>;

interface RowError {
  rowNumber: number;
  field?: string;
  reason: string;
}

/** Một dòng đã qua kiểm tra định dạng. */
interface ParsedRow {
  rowNumber: number;
  apartmentCode: string;
  fullName: string;
  dateOfBirth: string;
  gender: Gender;
  identityNumber?: string;
  relationshipToHead: string;
  isHead: boolean;
  areaM2?: number;
  moveInDate?: string;
}

/** Việc cần làm cho một căn hộ: tạo hộ mới từ dòng chủ hộ, hoặc thêm vào hộ đang ở. */
interface ApartmentPlan {
  apartmentCode: string;
  head?: ParsedRow & { areaM2: number; moveInDate: string };
  existingHouseholdId?: number;
  members: ParsedRow[];
}

/** Dòng lỗi dùng để thoát sớm khi đọc một ô. */
class CellError extends Error {
  constructor(
    public column: ImportColumn,
    message: string,
  ) {
    super(message);
  }
}

/* ---------- Đọc giá trị ô Excel ---------- */

type Raw = string | number | boolean | Date | null;

/** Lấy giá trị thô của ô: công thức lấy kết quả, chữ định dạng (rich text) và liên kết lấy phần chữ. */
function rawValue(cell: ExcelJS.Cell): Raw {
  const v: unknown = cell.value;
  if (v === null || v === undefined) return null;
  if (v instanceof Date || typeof v === "string" || typeof v === "number" || typeof v === "boolean") return v;
  if (typeof v === "object") {
    if ("result" in v) return (v as { result: Raw }).result ?? null;
    if ("richText" in v) return (v as { richText: { text: string }[] }).richText.map((t) => t.text).join("");
    if ("text" in v) return String((v as { text: unknown }).text);
  }
  return null;
}

const isBlank = (v: Raw) => v === null || (typeof v === "string" && v.trim() === "");

const pad2 = (n: number) => String(n).padStart(2, "0");
const utcDateOnly = (d: Date) => `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;

function textOf(v: Raw): string {
  if (v === null) return "";
  if (v instanceof Date) return utcDateOnly(v);
  return String(v).trim();
}

/** Ngày từ ô Excel: ô kiểu ngày, số ngày kiểu Excel, "dd/mm/yyyy" hoặc "yyyy-mm-dd" → "yyyy-mm-dd". */
function dateOf(v: Raw): string | null {
  // exceljs trả ô ngày dưới dạng Date ở 00:00 UTC
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : utcDateOnly(v);
  // Số sê-ri ngày của Excel: ngày 0 là 30/12/1899
  if (typeof v === "number") return utcDateOnly(new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86_400_000));
  const s = textOf(v);
  const dmy = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  const iso = dmy ? `${dmy[3]}-${pad2(Number(dmy[2]))}-${pad2(Number(dmy[1]))}` : s;
  return dateString.safeParse(iso).success ? iso : null;
}

/** CCCD gõ thành số làm mất số 0 ở đầu: bù lại cho đủ 9 hoặc 12 chữ số. */
function identityOf(v: Raw): string {
  if (typeof v === "number") {
    const digits = String(Math.trunc(v));
    return digits.padStart(digits.length <= 9 ? 9 : 12, "0");
  }
  return textOf(v).replace(/\s/g, "");
}

/** "nam", "NỮ" vẫn nhận; giá trị khác báo lỗi tiếng Việt thay vì thông báo mặc định của zod. */
function genderOf(v: Raw): Gender {
  const s = textOf(v).toLowerCase();
  const found = gender.options.find((g) => g.toLowerCase() === s);
  if (!found) throw new CellError("gender", 'Giới tính phải là "Nam", "Nữ" hoặc "Khác".');
  return found;
}

function areaOf(v: Raw): number | null {
  if (typeof v === "number") return v;
  const n = Number(textOf(v).replace(",", "."));
  return textOf(v) !== "" && Number.isFinite(n) ? n : null;
}

/** Kiểm tra bằng schema zod; lỗi thì ném CellError mang thông báo đầu tiên. */
function check<T>(schema: z.ZodType<T, z.ZodTypeDef, unknown>, column: ImportColumn, value: unknown): T {
  const r = schema.safeParse(value);
  if (!r.success) throw new CellError(column, r.error.issues[0]?.message ?? "Giá trị không hợp lệ.");
  return r.data;
}

/** Thông báo lỗi nghiệp vụ dễ đọc từ AppError (lỗi theo trường thì lấy câu của trường đó). */
function reasonOf(err: unknown): string {
  if (!(err instanceof AppError)) throw err;
  const fields = err.details?.fields as { message: string }[] | undefined;
  return fields?.[0]?.message ?? err.message;
}

/** Khóa nhận diện một người trong một căn: họ tên (bỏ dấu, chữ thường) + ngày sinh. */
const personKey = (apartment: string, name: string, dateOfBirth: string) =>
  `${apartment}|${headerKey(name)}|${dateOfBirth}`;

const isHeadRelationship = (s: string) => s.trim().toLowerCase() === HEAD_RELATIONSHIP.toLowerCase();

/* ---------- Đọc file ---------- */

async function readSheet(buffer: Buffer) {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    throw fieldError("file", "File không phải Excel .xlsx hợp lệ.");
  }
  const ws = wb.worksheets[0];
  if (!ws) throw fieldError("file", "File không có trang tính nào.");

  // Hàng 1 là tiêu đề: tìm vị trí từng cột theo tên (cho phép đổi thứ tự cột)
  const columnIndex = new Map<ImportColumn, number>();
  const wanted = new Map(Object.entries(IMPORT_COLUMNS).map(([k, label]) => [headerKey(label), k as ImportColumn]));
  ws.getRow(1).eachCell((cell, col) => {
    const key = wanted.get(headerKey(textOf(rawValue(cell))));
    if (key && !columnIndex.has(key)) columnIndex.set(key, col);
  });
  const missing = REQUIRED_COLUMNS.filter((c) => !columnIndex.has(c));
  if (missing.length > 0) {
    throw fieldError("file", `File không đúng mẫu, thiếu cột: ${missing.map((c) => IMPORT_COLUMNS[c]).join(", ")}.`);
  }

  const rows: { rowNumber: number; values: Record<ImportColumn, Raw> }[] = [];
  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const values = Object.fromEntries(
      [...columnIndex].map(([key, col]) => [key, rawValue(row.getCell(col))]),
    ) as Record<ImportColumn, Raw>;
    if (Object.values(values).every(isBlank)) continue; // bỏ dòng trống, không tính vào tổng
    rows.push({ rowNumber: r, values });
  }
  if (rows.length === 0) throw fieldError("file", "File không có dòng dữ liệu nào.");
  if (rows.length > MAX_IMPORT_ROWS) {
    throw fieldError("file", `File có ${rows.length} dòng, vượt quá giới hạn ${MAX_IMPORT_ROWS} dòng mỗi lần nhập.`);
  }
  return rows;
}

/** Kiểm tra định dạng một dòng (chưa xét trùng lặp và trạng thái căn hộ). */
function parseRow(rowNumber: number, v: Record<ImportColumn, Raw>): ParsedRow {
  const required = (column: ImportColumn) => {
    if (isBlank(v[column])) throw new CellError(column, `Thiếu ${IMPORT_COLUMNS[column]}.`);
  };
  required("apartmentCode");
  required("fullName");
  required("dateOfBirth");
  required("gender");
  required("relationshipToHead");

  const dateOfBirth = dateOf(v.dateOfBirth);
  if (!dateOfBirth) throw new CellError("dateOfBirth", "Ngày sinh không hợp lệ (dạng dd/mm/yyyy).");
  const relationship = check(relationshipToHead, "relationshipToHead", textOf(v.relationshipToHead));
  const parsed: ParsedRow = {
    rowNumber,
    apartmentCode: check(apartmentCode, "apartmentCode", textOf(v.apartmentCode)),
    fullName: check(fullName, "fullName", textOf(v.fullName)),
    dateOfBirth,
    gender: genderOf(v.gender),
    identityNumber: isBlank(v.identityNumber)
      ? undefined
      : check(identityNumber, "identityNumber", identityOf(v.identityNumber)),
    relationshipToHead: isHeadRelationship(relationship) ? HEAD_RELATIONSHIP : relationship,
    isHead: isHeadRelationship(relationship),
  };

  if (parsed.isHead) {
    required("areaM2");
    required("moveInDate");
    const area = areaOf(v.areaM2);
    if (area === null) throw new CellError("areaM2", "Diện tích phải là số (ví dụ 72,5).");
    parsed.areaM2 = check(areaM2, "areaM2", area);
    const moveIn = dateOf(v.moveInDate);
    if (!moveIn) throw new CellError("moveInDate", "Ngày chuyển đến không hợp lệ (dạng dd/mm/yyyy).");
    parsed.moveInDate = moveIn;
  }

  try {
    checkPerson("", parsed.dateOfBirth, parsed.identityNumber);
  } catch (err) {
    const column: ImportColumn = reasonOf(err).includes("CCCD") ? "identityNumber" : "dateOfBirth";
    throw new CellError(column, reasonOf(err));
  }
  return parsed;
}

/* ---------- Nhập ---------- */

/**
 * US13: nhập hộ và nhân khẩu từ file Excel theo mẫu. Dòng hợp lệ được nhập, dòng lỗi bị bỏ qua và
 * trả về kèm số dòng, cột và lý do. dryRun = true chỉ kiểm tra, không ghi dữ liệu.
 * Ghi dữ liệu qua createHousehold/createMember để dùng đúng quy tắc và nhật ký như khi nhập tay.
 */
export async function importHouseholdsAndMembers(buffer: Buffer, dryRun: boolean, actorId: number | null) {
  const rows = await readSheet(buffer);
  const errors: RowError[] = [];
  const fail = (rowNumber: number, reason: string, column?: ImportColumn) =>
    errors.push({ rowNumber, reason, ...(column ? { field: IMPORT_COLUMNS[column] } : {}) });

  // 1. Định dạng từng dòng
  const parsed: ParsedRow[] = [];
  for (const { rowNumber, values } of rows) {
    try {
      parsed.push(parseRow(rowNumber, values));
    } catch (err) {
      if (!(err instanceof CellError)) throw err;
      fail(rowNumber, err.message, err.column);
    }
  }

  // 2. Trùng CCCD: trong file (giữ dòng đầu tiên) và với dữ liệu đã có
  const identities = parsed.flatMap((p) => (p.identityNumber ? [p.identityNumber] : []));
  const taken = new Set(
    (
      await prisma.nhanKhau.findMany({ where: { soCccd: { in: identities } }, select: { soCccd: true } })
    ).map((m) => m.soCccd),
  );
  const firstRowOf = new Map<string, number>();
  const unique = parsed.filter((p) => {
    if (!p.identityNumber) return true;
    if (taken.has(p.identityNumber)) {
      fail(p.rowNumber, "Số CCCD đã tồn tại trong hệ thống.", "identityNumber");
      return false;
    }
    const first = firstRowOf.get(p.identityNumber);
    if (first !== undefined) {
      fail(p.rowNumber, `Trùng số CCCD với dòng ${first} trong file.`, "identityNumber");
      return false;
    }
    firstRowOf.set(p.identityNumber, p.rowNumber);
    return true;
  });

  // Cùng căn, cùng họ tên và ngày sinh là một người (bắt được cả người chưa có CCCD)
  const personRowOf = new Map<string, number>();
  const distinct = unique.filter((p) => {
    const key = personKey(p.apartmentCode, p.fullName, p.dateOfBirth);
    const first = personRowOf.get(key);
    if (first !== undefined) {
      fail(p.rowNumber, `Trùng họ tên và ngày sinh với dòng ${first} trong file.`, "fullName");
      return false;
    }
    personRowOf.set(key, p.rowNumber);
    return true;
  });

  // 3. Gom theo căn hộ: căn đã có hộ đang ở thì thêm nhân khẩu; chưa có thì cần một dòng chủ hộ
  const codes = [...new Set(distinct.map((p) => p.apartmentCode))];
  const occupied = new Map(
    (
      await prisma.hoGiaDinh.findMany({
        where: { trangThai: "DANG_O", canHo: { maCanHo: { in: codes } } },
        select: { id: true, canHo: { select: { maCanHo: true } } },
      })
    ).map((h) => [h.canHo.maCanHo, h.id]),
  );
  // Nhân khẩu đã có trong các hộ đang ở đó: nhập lại cùng file không thêm trùng người
  const codeOfHousehold = new Map([...occupied].map(([code, id]) => [id, code]));
  const existingPeople = new Set(
    (
      await prisma.nhanKhau.findMany({
        where: { hoGiaDinhId: { in: [...occupied.values()] } },
        select: { hoGiaDinhId: true, hoTen: true, ngaySinh: true },
      })
    ).map((m) => personKey(codeOfHousehold.get(m.hoGiaDinhId)!, m.hoTen, utcDateOnly(m.ngaySinh))),
  );

  const plans: ApartmentPlan[] = [];
  for (const code of codes) {
    const group = distinct.filter((p) => p.apartmentCode === code);
    const plan: ApartmentPlan = { apartmentCode: code, members: [] };
    const householdId = occupied.get(code);

    if (householdId !== undefined) {
      plan.existingHouseholdId = householdId;
      for (const p of group) {
        if (p.isHead) fail(p.rowNumber, `Căn ${code} đã có hộ đang ở; đổi chủ hộ qua biến động DOI_CHU_HO.`, "relationshipToHead");
        else if (existingPeople.has(personKey(code, p.fullName, p.dateOfBirth))) {
          fail(p.rowNumber, `Nhân khẩu này đã có trong hộ căn ${code} (trùng họ tên và ngày sinh).`, "fullName");
        } else plan.members.push(p);
      }
    } else {
      const heads = group.filter((p) => p.isHead);
      for (const extra of heads.slice(1)) {
        fail(extra.rowNumber, `Căn ${code} đã có dòng chủ hộ ở dòng ${heads[0].rowNumber}.`, "relationshipToHead");
      }
      const others = group.filter((p) => !p.isHead);
      if (heads.length === 0) {
        for (const p of others) {
          fail(p.rowNumber, `Căn ${code} chưa có hộ đang ở: cần một dòng "Chủ hộ" hợp lệ cho căn này.`, "apartmentCode");
        }
        continue;
      }
      plan.head = heads[0] as ApartmentPlan["head"];
      plan.members = others;
    }
    plans.push(plan);
  }

  // 4. Ghi dữ liệu (bỏ qua khi chỉ kiểm tra)
  let successRows = plans.reduce((n, p) => n + (p.head ? 1 : 0) + p.members.length, 0);
  if (!dryRun) {
    successRows = 0;
    for (const plan of plans) {
      let householdId = plan.existingHouseholdId;
      if (plan.head) {
        const h = plan.head;
        try {
          const created = await createHousehold(
            {
              apartmentCode: h.apartmentCode,
              areaM2: h.areaM2,
              moveInDate: h.moveInDate,
              headMember: {
                fullName: h.fullName,
                dateOfBirth: h.dateOfBirth,
                gender: h.gender,
                ...(h.identityNumber ? { identityNumber: h.identityNumber } : {}),
              },
            },
            actorId,
          );
          householdId = created.id;
          successRows++;
        } catch (err) {
          fail(h.rowNumber, reasonOf(err));
          for (const m of plan.members) fail(m.rowNumber, `Không nhập được vì dòng chủ hộ (dòng ${h.rowNumber}) bị lỗi.`);
          continue;
        }
      }
      for (const m of plan.members) {
        try {
          await createMember(
            householdId!,
            {
              fullName: m.fullName,
              dateOfBirth: m.dateOfBirth,
              gender: m.gender,
              relationshipToHead: m.relationshipToHead,
              ...(m.identityNumber ? { identityNumber: m.identityNumber } : {}),
            },
            actorId,
          );
          successRows++;
        } catch (err) {
          fail(m.rowNumber, reasonOf(err));
        }
      }
    }
  }

  errors.sort((a, b) => a.rowNumber - b.rowNumber);
  return {
    totalRows: rows.length,
    successRows,
    errorRows: new Set(errors.map((e) => e.rowNumber)).size,
    errors,
  };
}
