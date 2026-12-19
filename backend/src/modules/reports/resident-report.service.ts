import { prisma } from "../../lib/db.js";
import { AppError } from "../../lib/errors.js";
import { parseDateOnly, toDateOnly, today } from "../../lib/dates.js";
import { dmy } from "./report-format.js";
import { preparerName } from "./reports.service.js";
import type { ResidentReportQuery } from "./resident-report.schema.js";

/** Tình trạng cư trú tại ngày chốt (người đã chuyển đi, qua đời hoặc chưa đến thì không có mặt). */
type StatusOnDay = "THUONG_TRU" | "TAM_TRU" | "TAM_VANG";

const STATUS_LABEL: Record<StatusOnDay, string> = {
  THUONG_TRU: "Thường trú",
  TAM_TRU: "Tạm trú",
  TAM_VANG: "Tạm vắng",
};

export type Cell = string | number | Date | null;

export interface ReportColumn {
  header: string;
  width: number;
  /** Định dạng số/ngày của Excel; "@" = văn bản (giữ số 0 đầu của CCCD). */
  numFmt?: string;
}

/** Một báo cáo dạng bảng: phần đầu (tiêu đề, phạm vi, ngày xuất, người xuất), tóm tắt và bảng dữ liệu. */
export interface TableReport {
  title: string;
  sheetName: string;
  scope: [string, string];
  preparedBy: string;
  preparedAt: Date;
  summary: [string, number][];
  columns: ReportColumn[];
  rows: Cell[][];
  fileName: string;
}

const DATE = "dd/mm/yyyy";
const noData = () => new AppError(404, "NO_DATA_TO_EXPORT", "Không có dữ liệu phù hợp để xuất báo cáo.");
const asDate = (d: Date) => parseDateOnly(toDateOnly(d)); // giữ 00:00 UTC để Excel hiện đúng ngày

/* ---------- Dựng lại hộ và nhân khẩu tại một ngày ---------- */

/**
 * DB chỉ lưu trạng thái hiện tại, nên trạng thái tại ngày D được suy ra từ lịch sử:
 * - Nhân khẩu có mặt từ ngày biến động SINH_MOI/CHUYEN_DEN; không có biến động đăng ký thì từ ngày
 *   hộ chuyển đến (không sớm hơn ngày sinh). Người tạm trú chỉ có mặt trong thời gian bản ghi tạm trú.
 * - Nhân khẩu không còn từ ngày biến động CHUYEN_DI/QUA_DOI. Đã chuyển đi/qua đời mà không có biến
 *   động (dữ liệu cũ) thì không biết ngày, nên coi như không có mặt.
 * - Tạm vắng tại D nếu có bản ghi tạm vắng phủ ngày D.
 * - Chủ hộ tại D: lần ngược các biến động đổi chủ hộ (có chu_ho_moi_id) xảy ra sau D.
 * - Hộ có mặt nếu đã chuyển đến trước hoặc trong ngày D và chưa ngừng quản lý trước D; ngày ngừng
 *   quản lý lấy theo biến động CHUYEN_DI muộn nhất của nhân khẩu trong hộ.
 */
async function snapshot(day: string) {
  const [households, members, events, records] = await Promise.all([
    prisma.hoGiaDinh.findMany({ include: { canHo: true } }),
    prisma.nhanKhau.findMany(),
    prisma.bienDongNhanKhau.findMany({
      select: { nhanKhauId: true, loaiBienDong: true, ngayBienDong: true, chuHoMoiId: true },
      orderBy: [{ ngayBienDong: "asc" }, { id: "asc" }],
    }),
    prisma.tamTruTamVang.findMany({ select: { nhanKhauId: true, loaiKhaiBao: true, tuNgay: true, denNgay: true } }),
  ]);

  const householdById = new Map(households.map((h) => [h.id, h]));
  const eventsOf = groupBy(events, (e) => e.nhanKhauId);
  const recordsOf = groupBy(records, (r) => r.nhanKhauId);
  const covers = (r: { tuNgay: Date; denNgay: Date }) => toDateOnly(r.tuNgay) <= day && toDateOnly(r.denNgay) >= day;

  // Ngày nhân khẩu rời hộ (chuyển đi, qua đời); null = vẫn còn, UNKNOWN = đã rời nhưng không rõ ngày
  const UNKNOWN = "0000-01-01";
  const leaveDate = new Map<number, string | null>();
  for (const m of members) {
    const gone = (eventsOf.get(m.id) ?? []).find((e) => e.loaiBienDong === "CHUYEN_DI" || e.loaiBienDong === "QUA_DOI");
    leaveDate.set(
      m.id,
      gone ? toDateOnly(gone.ngayBienDong) : ["DA_CHUYEN_DI", "DA_QUA_DOI"].includes(m.trangThai) ? UNKNOWN : null,
    );
  }

  const membersOfHousehold = groupBy(members, (m) => m.hoGiaDinhId);
  const presentHouseholds = households.filter((h) => {
    if (toDateOnly(h.ngayChuyenDen) > day) return false;
    if (h.trangThai === "DANG_O") return true;
    const leaves = (membersOfHousehold.get(h.id) ?? [])
      .map((m) => leaveDate.get(m.id))
      .filter((d): d is string => !!d && d !== UNKNOWN)
      .sort();
    const movedOut = leaves.at(-1);
    return movedOut !== undefined && movedOut > day;
  });
  const householdPresent = new Set(presentHouseholds.map((h) => h.id));

  const presentMembers: { member: (typeof members)[number]; status: StatusOnDay }[] = [];
  for (const m of members) {
    // Nhân khẩu chỉ được tính khi hộ của họ có mặt tại ngày chốt
    if (!householdPresent.has(m.hoGiaDinhId)) continue;
    const household = householdById.get(m.hoGiaDinhId)!;
    const evs = eventsOf.get(m.id) ?? [];
    const recs = recordsOf.get(m.id) ?? [];
    const leave = leaveDate.get(m.id) ?? null;
    if (leave !== null && leave <= day) continue;

    const tempStays = recs.filter((r) => r.loaiKhaiBao === "TAM_TRU");
    const isTempResident = m.trangThai === "TAM_TRU" || (tempStays.length > 0 && !m.isChuHo);
    if (isTempResident) {
      if (tempStays.some(covers)) presentMembers.push({ member: m, status: "TAM_TRU" });
      continue;
    }

    const registered = evs.find((e) => e.loaiBienDong === "SINH_MOI" || e.loaiBienDong === "CHUYEN_DEN");
    const birth = toDateOnly(m.ngaySinh);
    const moveIn = toDateOnly(household.ngayChuyenDen);
    const join = registered ? toDateOnly(registered.ngayBienDong) : birth > moveIn ? birth : moveIn;
    if (join > day) continue;

    const away = recs.some((r) => r.loaiKhaiBao === "TAM_VANG" && covers(r));
    presentMembers.push({ member: m, status: away ? "TAM_VANG" : "THUONG_TRU" });
  }

  // Chủ hộ tại ngày D: bắt đầu từ chủ hộ hiện tại, lùi qua các lần đổi chủ hộ sau D (muộn nhất trước)
  const headOf = new Map<number, number>();
  for (const m of members) if (m.isChuHo) headOf.set(m.hoGiaDinhId, m.id);
  const memberById = new Map(members.map((m) => [m.id, m]));
  const headChanges = events.filter((e) => e.chuHoMoiId !== null && toDateOnly(e.ngayBienDong) > day).reverse();
  for (const e of headChanges) headOf.set(memberById.get(e.nhanKhauId)!.hoGiaDinhId, e.nhanKhauId);

  const membersByHousehold = groupBy(presentMembers, (p) => p.member.hoGiaDinhId);

  return { presentHouseholds, membersByHousehold, presentMembers, headOf, householdById };
}

function groupBy<T, K>(items: T[], key: (item: T) => K): Map<K, T[]> {
  const map = new Map<K, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = map.get(k);
    if (list) list.push(item);
    else map.set(k, [item]);
  }
  return map;
}

/**
 * Quan hệ với chủ hộ tại ngày chốt. DB chỉ lưu quan hệ hiện tại: người là chủ hộ hôm nay nhưng chưa
 * là chủ hộ tại ngày chốt thì không biết quan hệ cũ (biến động đổi chủ hộ không lưu), ghi "Thành viên".
 */
function relationshipOnDay(m: { quanHeChuHo: string }, headOnDay: boolean): string {
  if (headOnDay) return "Chủ hộ";
  return m.quanHeChuHo.trim().toLowerCase() === "chủ hộ" ? "Thành viên" : m.quanHeChuHo;
}

function statusCounts(statuses: StatusOnDay[]): [string, number][] {
  const count = (s: StatusOnDay) => statuses.filter((x) => x === s).length;
  return [
    ["Tổng số nhân khẩu", statuses.length],
    ["Thường trú", count("THUONG_TRU")],
    ["Tạm trú", count("TAM_TRU")],
    ["Tạm vắng", count("TAM_VANG")],
  ];
}

/* ---------- Ba loại báo cáo ---------- */

async function householdsReport(day: string) {
  const { presentHouseholds, membersByHousehold, headOf } = await snapshot(day);
  const sorted = [...presentHouseholds].sort((a, b) => a.canHo.maCanHo.localeCompare(b.canHo.maCanHo) || a.id - b.id);
  const allStatuses: StatusOnDay[] = [];

  const rows: Cell[][] = sorted.map((h, i) => {
    const present = membersByHousehold.get(h.id) ?? [];
    const statuses = present.map((p) => p.status);
    allStatuses.push(...statuses);
    const head = present.find((p) => p.member.id === headOf.get(h.id))?.member;
    const count = (s: StatusOnDay) => statuses.filter((x) => x === s).length;
    return [
      i + 1,
      h.canHo.maCanHo,
      h.maHoKhau,
      head?.hoTen ?? "—",
      Number(h.canHo.dienTich),
      asDate(h.ngayChuyenDen),
      present.length,
      count("THUONG_TRU"),
      count("TAM_TRU"),
      count("TAM_VANG"),
    ];
  });

  return {
    title: "BÁO CÁO DANH SÁCH HỘ GIA ĐÌNH",
    sheetName: "Hộ gia đình",
    summary: [["Tổng số hộ", rows.length] as [string, number], ...statusCounts(allStatuses)],
    columns: [
      { header: "STT", width: 6 },
      { header: "Mã căn hộ", width: 12 },
      { header: "Mã hộ khẩu", width: 16 },
      { header: "Chủ hộ", width: 28 },
      { header: "Diện tích (m²)", width: 14, numFmt: "#,##0.00" },
      { header: "Ngày chuyển đến", width: 16, numFmt: DATE },
      { header: "Số nhân khẩu", width: 13 },
      { header: "Thường trú", width: 11 },
      { header: "Tạm trú", width: 10 },
      { header: "Tạm vắng", width: 10 },
    ],
    rows,
    fileName: `bao-cao-ho-gia-dinh_${day}.xlsx`,
  };
}

async function membersReport(day: string) {
  const { presentMembers, headOf, householdById } = await snapshot(day);
  const isHead = (m: { id: number; hoGiaDinhId: number }) => headOf.get(m.hoGiaDinhId) === m.id;
  const code = (householdId: number) => householdById.get(householdId)!.canHo.maCanHo;
  const sorted = [...presentMembers].sort(
    (a, b) =>
      code(a.member.hoGiaDinhId).localeCompare(code(b.member.hoGiaDinhId)) ||
      Number(isHead(b.member)) - Number(isHead(a.member)) ||
      a.member.id - b.member.id,
  );

  const rows: Cell[][] = sorted.map(({ member: m, status }, i) => [
    i + 1,
    code(m.hoGiaDinhId),
    m.hoTen,
    asDate(m.ngaySinh),
    m.gioiTinh,
    m.soCccd ?? "",
    relationshipOnDay(m, isHead(m)),
    STATUS_LABEL[status],
  ]);

  return {
    title: "BÁO CÁO DANH SÁCH NHÂN KHẨU",
    sheetName: "Nhân khẩu",
    summary: statusCounts(sorted.map((p) => p.status)),
    columns: [
      { header: "STT", width: 6 },
      { header: "Mã căn hộ", width: 12 },
      { header: "Họ tên", width: 28 },
      { header: "Ngày sinh", width: 13, numFmt: DATE },
      { header: "Giới tính", width: 10 },
      { header: "Số CCCD", width: 16, numFmt: "@" },
      { header: "Quan hệ với chủ hộ", width: 20 },
      { header: "Tình trạng cư trú", width: 17 },
    ],
    rows,
    fileName: `bao-cao-nhan-khau_${day}.xlsx`,
  };
}

async function residenceRecordsReport(from: string, to: string) {
  const records = await prisma.tamTruTamVang.findMany({
    where: { tuNgay: { lte: parseDateOnly(to) }, denNgay: { gte: parseDateOnly(from) } },
    include: { nhanKhau: { select: { hoTen: true, hoGiaDinh: { select: { canHo: { select: { maCanHo: true } } } } } } },
    orderBy: [{ tuNgay: "asc" }, { id: "asc" }],
  });

  const rows: Cell[][] = records.map((r, i) => [
    i + 1,
    r.loaiKhaiBao === "TAM_TRU" ? "Tạm trú" : "Tạm vắng",
    r.nhanKhau.hoGiaDinh.canHo.maCanHo,
    r.nhanKhau.hoTen,
    asDate(r.tuNgay),
    asDate(r.denNgay),
    r.lyDo ?? "",
    r.diaChiLienQuan ?? "",
    asDate(r.ngayTao),
  ]);

  return {
    title: "BÁO CÁO TẠM TRÚ, TẠM VẮNG",
    sheetName: "Tạm trú tạm vắng",
    summary: [
      ["Tổng số bản ghi", records.length],
      ["Tạm trú", records.filter((r) => r.loaiKhaiBao === "TAM_TRU").length],
      ["Tạm vắng", records.filter((r) => r.loaiKhaiBao === "TAM_VANG").length],
    ] as [string, number][],
    columns: [
      { header: "STT", width: 6 },
      { header: "Loại", width: 10 },
      { header: "Mã căn hộ", width: 12 },
      { header: "Họ tên", width: 28 },
      { header: "Từ ngày", width: 12, numFmt: DATE },
      { header: "Đến ngày", width: 12, numFmt: DATE },
      { header: "Lý do", width: 30 },
      { header: "Địa chỉ liên quan", width: 32 },
      { header: "Ngày khai báo", width: 14, numFmt: DATE },
    ],
    rows,
    fileName: `bao-cao-tam-tru-tam-vang_${from}_${to}.xlsx`,
  };
}

/** US12: dữ liệu báo cáo; không có dòng nào thì báo NO_DATA_TO_EXPORT thay vì tạo file rỗng. */
export async function buildResidentReport(q: ResidentReportQuery, userId: number | null): Promise<TableReport> {
  const day = q.asOf ?? today();
  const [body, preparedBy] = await Promise.all([
    q.reportType === "HOUSEHOLDS"
      ? householdsReport(day)
      : q.reportType === "MEMBERS"
        ? membersReport(day)
        : residenceRecordsReport(q.from!, q.to!),
    preparerName(userId),
  ]);
  if (body.rows.length === 0) throw noData();

  const scope: [string, string] =
    q.reportType === "RESIDENCE_RECORDS"
      ? ["Khoảng thời gian", `${dmy(q.from!)} – ${dmy(q.to!)}`]
      : ["Ngày chốt dữ liệu", dmy(day)];
  return { ...body, scope, preparedBy, preparedAt: new Date() };
}
