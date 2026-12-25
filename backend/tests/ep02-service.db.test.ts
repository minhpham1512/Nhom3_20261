/**
 * Test tầng service của NV2 (US07–US11) trên CSDL thật (Docker, npm run db:up).
 *
 * Khác với ep02-households-residency.test.ts (chỉ kiểm tra zod), file này kiểm tra các quy tắc
 * nghiệp vụ nằm trong service và CSDL: trùng CCCD, 14 tuổi, đúng 1 chủ hộ, thay chủ hộ,
 * tạm vắng, hộ còn nợ, khóa tài khoản cư dân.
 *
 * Dữ liệu test: căn hộ mã "TSV-…", tài khoản "tsv_…", khoản thu "TSV-…".
 * Dọn sạch trước và sau khi chạy. Chưa bật CSDL thì các test tự bỏ qua.
 */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, before, describe, it, type TestContext } from "node:test";
import { prisma } from "../src/lib/db.js";
import { AppError } from "../src/lib/errors.js";
import { today } from "../src/lib/dates.js";
import {
  checkPerson,
  createHousehold,
  createMember,
  deleteHousehold,
  getMember,
  updateMember,
} from "../src/modules/households/households.service.js";
import {
  householdCreateBody,
  memberCreateBody,
  memberUpdateBody,
} from "../src/modules/households/households.schema.js";
import {
  createMemberEvent,
  createResidenceRecord,
  listResidenceRecords,
} from "../src/modules/residency/residency.service.js";
import {
  listResidenceRecordsQuery,
  memberEventCreateBody,
  residenceRecordCreateBody,
} from "../src/modules/residency/residency.schema.js";

/* ---------- Dọn dữ liệu test ---------- */

const HH = `SELECT h.id FROM ho_gia_dinh h JOIN can_ho c ON c.id = h.can_ho_id WHERE c.ma_can_ho LIKE 'TSV-%'`;
const MEM = `SELECT id FROM nhan_khau WHERE ho_gia_dinh_id IN (${HH})`;
const ACC = `SELECT id FROM tai_khoan WHERE ten_dang_nhap LIKE 'tsv\\_%'`;

async function cleanup() {
  // Thứ tự xóa theo khóa ngoại (NO ACTION): bảng con trước, bảng cha sau.
  await prisma.$transaction([
    prisma.$executeRawUnsafe(`
      DELETE FROM nhat_ky_thao_tac WHERE tai_khoan_id IN (${ACC})
        OR (ten_bang = 'ho_gia_dinh' AND ban_ghi_id IN (${HH}))
        OR (ten_bang = 'nhan_khau' AND ban_ghi_id IN (${MEM}))
        OR (ten_bang = 'bien_dong_nhan_khau' AND ban_ghi_id IN (SELECT id FROM bien_dong_nhan_khau WHERE nhan_khau_id IN (${MEM})))
        OR (ten_bang = 'tam_tru_tam_vang' AND ban_ghi_id IN (SELECT id FROM tam_tru_tam_vang WHERE nhan_khau_id IN (${MEM})))
        OR (ten_bang = 'tai_khoan' AND ban_ghi_id IN (${ACC}))`),
    prisma.$executeRawUnsafe(`DELETE FROM tai_khoan WHERE id IN (${ACC})`), // phiên đăng nhập xóa theo (CASCADE)
    prisma.$executeRawUnsafe(`DELETE FROM tam_tru_tam_vang WHERE nhan_khau_id IN (${MEM})`),
    prisma.$executeRawUnsafe(
      `DELETE FROM bien_dong_nhan_khau WHERE nhan_khau_id IN (${MEM}) OR chu_ho_moi_id IN (${MEM})`,
    ),
    prisma.$executeRawUnsafe(`DELETE FROM phi_phai_nop WHERE ho_gia_dinh_id IN (${HH})`),
    prisma.$executeRawUnsafe(`DELETE FROM khoan_thu WHERE ten_khoan_thu LIKE 'TSV-%'`),
    prisma.$executeRawUnsafe(`DELETE FROM nhan_khau WHERE ho_gia_dinh_id IN (${HH})`),
    prisma.$executeRawUnsafe(`DELETE FROM ho_gia_dinh WHERE id IN (${HH})`),
    prisma.$executeRawUnsafe(`DELETE FROM can_ho WHERE ma_can_ho LIKE 'TSV-%'`),
  ]);
}

/* ---------- Tiện ích ---------- */

let dbReady = false;
let actorId = 0; // tài khoản ADMIN có sẵn trong seed, dùng làm người thực hiện

/** Chưa có CSDL thì bỏ qua test thay vì báo lỗi. */
function needDb(t: TestContext) {
  if (!dbReady) t.skip("Chưa bật CSDL (npm run db:up)");
  return dbReady;
}

const RUN = randomBytes(3).toString("hex").toUpperCase();
let seq = 0;
const nextApartment = () => `TSV-${RUN}-${++seq}`;
const nextCccd = () => `99${String(Date.now()).slice(-6)}${String(++seq).padStart(4, "0")}`;

const iso = (d: Date) => d.toISOString().slice(0, 10);
function shift(days: number, years = 0) {
  const [y, m, d] = today().split("-").map(Number) as [number, number, number];
  return iso(new Date(Date.UTC(y - years, m - 1, d + days)));
}
const yearsAgo = (n: number) => shift(0, n);

/** Lời hứa phải bị từ chối bằng AppError đúng mã HTTP và mã lỗi. */
async function rejectsWith(p: Promise<unknown>, status: number, code: string) {
  await assert.rejects(p, (err: unknown) => {
    assert.ok(err instanceof AppError, `Mong đợi AppError, nhận được: ${String(err)}`);
    assert.equal(err.status, status, `Sai mã HTTP (${err.code}: ${err.message})`);
    assert.equal(err.code, code);
    return true;
  });
}

/** Tạo hộ mới đang ở, chủ hộ 40 tuổi. */
async function newHousehold() {
  const created = await createHousehold(
    householdCreateBody.parse({
      apartmentCode: nextApartment(),
      areaM2: 70,
      moveInDate: shift(-30),
      headMember: { fullName: "Chủ Hộ Test", dateOfBirth: yearsAgo(40), gender: "Nam", identityNumber: nextCccd() },
    }),
    actorId,
  );
  return { id: created!.id, apartmentCode: created!.apartmentCode, headId: created!.headMemberId! };
}

/** Thêm nhân khẩu thường trú (mặc định 30 tuổi, có CCCD). */
async function addMember(householdId: number, opts: { age?: number; cccd?: string | null; relationship?: string } = {}) {
  const body = {
    fullName: "Thành Viên Test",
    dateOfBirth: yearsAgo(opts.age ?? 30),
    gender: "Nữ",
    relationshipToHead: opts.relationship ?? "Vợ",
    ...(opts.cccd === null ? {} : { identityNumber: opts.cccd ?? nextCccd() }),
  };
  return (await createMember(householdId, memberCreateBody.parse(body), actorId))!;
}

/** Tài khoản cư dân gắn với một nhân khẩu, kèm một phiên đăng nhập đang mở. */
async function newResidentAccount(householdId: number, memberId: number) {
  const role = await prisma.vaiTro.findUniqueOrThrow({ where: { tenVaiTro: "CU_DAN" } });
  const account = await prisma.taiKhoan.create({
    data: {
      tenDangNhap: `tsv_${RUN}_${++seq}`.toLowerCase(),
      matKhauHash: "test-only",
      hoTen: "Cư Dân Test",
      vaiTroId: role.id,
      hoGiaDinhId: householdId,
      nhanKhauId: memberId,
    },
  });
  await prisma.phienDangNhap.create({
    data: { id: randomBytes(32).toString("hex"), taiKhoanId: account.id, hetHanLuc: new Date(Date.now() + 3_600_000) },
  });
  return account.id;
}

async function accountState(accountId: number) {
  const acc = await prisma.taiKhoan.findUniqueOrThrow({ where: { id: accountId } });
  const sessions = await prisma.phienDangNhap.count({ where: { taiKhoanId: accountId } });
  return { status: acc.trangThai, sessions };
}

/* ---------- Chuẩn bị ---------- */

before(async () => {
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    return; // không có CSDL: dbReady = false, các test DB sẽ skip
  }
  const admin = await prisma.taiKhoan.findFirst({
    where: { trangThai: "ACTIVE", vaiTro: { tenVaiTro: "ADMIN" } },
    orderBy: { id: "asc" },
  });
  assert.ok(admin, "Seed cần có ít nhất 1 tài khoản ADMIN (npm run db:seed)");
  actorId = admin.id;
  await cleanup(); // dọn dữ liệu sót lại nếu lần chạy trước bị dừng giữa chừng
  dbReady = true;
});

after(async () => {
  if (dbReady) await cleanup();
  await prisma.$disconnect();
});

/* ---------- Kiểm tra thuần (không cần CSDL) ---------- */

describe("NV2 service - checkPerson (US09 AC3)", () => {
  it("dưới 14 tuổi được để trống CCCD", () => {
    assert.doesNotThrow(() => checkPerson("", yearsAgo(10), null));
  });

  it("tròn 14 tuổi hôm nay mà thiếu CCCD → 400", () => {
    assert.throws(() => checkPerson("", yearsAgo(14), null), (e: AppError) => e.status === 400);
  });

  it("còn 1 ngày nữa mới đủ 14 tuổi thì vẫn được để trống", () => {
    assert.doesNotThrow(() => checkPerson("", shift(1, 14), null));
  });

  it("ngày sinh ở tương lai → 400", () => {
    assert.throws(() => checkPerson("", shift(1), "123456789012"), (e: AppError) => e.status === 400);
  });
});

/* ---------- US07 – Thêm hộ ---------- */

describe("NV2 service - US07 Thêm hộ gia đình", () => {
  it("tạo hộ kèm đúng 1 chủ hộ thường trú, mã hộ khẩu HK-<mã căn>", async (t) => {
    if (!needDb(t)) return;
    const h = await newHousehold();
    const row = await prisma.hoGiaDinh.findUniqueOrThrow({ where: { id: h.id }, include: { nhanKhau: true } });
    assert.equal(row.trangThai, "DANG_O");
    assert.equal(row.maHoKhau, `HK-${h.apartmentCode}`);
    assert.equal(row.nhanKhau.length, 1);
    assert.equal(row.nhanKhau[0]!.isChuHo, true);
    assert.equal(row.nhanKhau[0]!.trangThai, "THUONG_TRU");
    const log = await prisma.nhatKyThaoTac.count({ where: { tenBang: "ho_gia_dinh", banGhiId: h.id, hanhDong: "CREATE" } });
    assert.equal(log, 1, "phải ghi nhật ký thao tác (NFR-005)");
  });

  it("căn đã có hộ đang ở → 409 APARTMENT_OCCUPIED (AC2)", async (t) => {
    if (!needDb(t)) return;
    const h = await newHousehold();
    await rejectsWith(
      createHousehold(
        householdCreateBody.parse({
          apartmentCode: h.apartmentCode,
          areaM2: 70,
          moveInDate: today(),
          headMember: { fullName: "Người Khác", dateOfBirth: yearsAgo(35), gender: "Nam", identityNumber: nextCccd() },
        }),
        actorId,
      ),
      409,
      "APARTMENT_OCCUPIED",
    );
  });

  it("CCCD chủ hộ đã tồn tại → 409 DUPLICATE_IDENTITY_NUMBER", async (t) => {
    if (!needDb(t)) return;
    const h = await newHousehold();
    const head = await prisma.nhanKhau.findUniqueOrThrow({ where: { id: h.headId } });
    await rejectsWith(
      createHousehold(
        householdCreateBody.parse({
          apartmentCode: nextApartment(),
          areaM2: 50,
          moveInDate: today(),
          headMember: { fullName: "Trùng CCCD", dateOfBirth: yearsAgo(35), gender: "Nam", identityNumber: head.soCccd },
        }),
        actorId,
      ),
      409,
      "DUPLICATE_IDENTITY_NUMBER",
    );
  });

  it("chủ hộ từ 14 tuổi mà thiếu CCCD → 400, không tạo căn/hộ nào", async (t) => {
    if (!needDb(t)) return;
    const code = nextApartment();
    await rejectsWith(
      createHousehold(
        householdCreateBody.parse({
          apartmentCode: code,
          areaM2: 50,
          moveInDate: today(),
          headMember: { fullName: "Thiếu CCCD", dateOfBirth: yearsAgo(20), gender: "Nam" },
        }),
        actorId,
      ),
      400,
      "VALIDATION_ERROR",
    );
    assert.equal(await prisma.canHo.count({ where: { maCanHo: code } }), 0);
  });
});

/* ---------- US08 – Xóa (ngừng quản lý) hộ ---------- */

describe("NV2 service - US08 Ngừng quản lý hộ", () => {
  it("hộ còn khoản phí chưa nộp → 409 HOUSEHOLD_HAS_OUTSTANDING_DEBT, hộ vẫn DANG_O (AC3)", async (t) => {
    if (!needDb(t)) return;
    const h = await newHousehold();
    const fee = await prisma.khoanThu.create({
      data: { tenKhoanThu: `TSV-${RUN} phí test`, loaiKhoanThu: "BAT_BUOC", donGia: 7000n, trangThai: "NGUNG_AP_DUNG" },
    });
    const due = await prisma.phiPhaiNop.create({
      data: { hoGiaDinhId: h.id, khoanThuId: fee.id, kyThu: today().slice(0, 7), soTienPhaiNop: 490_000n },
    });
    await rejectsWith(deleteHousehold(h.id, actorId), 409, "HOUSEHOLD_HAS_OUTSTANDING_DEBT");
    assert.equal((await prisma.hoGiaDinh.findUniqueOrThrow({ where: { id: h.id } })).trangThai, "DANG_O");

    // Nộp đủ thì ngừng quản lý được.
    await prisma.phiPhaiNop.update({ where: { id: due.id }, data: { soTienDaNop: 490_000n, trangThai: "DA_NOP" } });
    await deleteHousehold(h.id, actorId);
    assert.equal((await prisma.hoGiaDinh.findUniqueOrThrow({ where: { id: h.id } })).trangThai, "DA_CHUYEN_DI");
  });

  it("xóa mềm: hộ và nhân khẩu → DA_CHUYEN_DI, có biến động CHUYEN_DI, tài khoản cư dân bị khóa", async (t) => {
    if (!needDb(t)) return;
    const h = await newHousehold();
    const wife = await addMember(h.id);
    const accountId = await newResidentAccount(h.id, wife.id);

    await deleteHousehold(h.id, actorId);

    const members = await prisma.nhanKhau.findMany({ where: { hoGiaDinhId: h.id } });
    assert.equal(members.length, 2, "không xóa cứng nhân khẩu");
    assert.ok(members.every((m) => m.trangThai === "DA_CHUYEN_DI"));
    const events = await prisma.bienDongNhanKhau.count({
      where: { nhanKhauId: { in: members.map((m) => m.id) }, loaiBienDong: "CHUYEN_DI" },
    });
    assert.equal(events, 2);
    assert.deepEqual(await accountState(accountId), { status: "INACTIVE", sessions: 0 });
  });

  it("hộ đã ngừng quản lý thì không thêm nhân khẩu được nữa → 400", async (t) => {
    if (!needDb(t)) return;
    const h = await newHousehold();
    await deleteHousehold(h.id, actorId);
    await rejectsWith(addMember(h.id), 400, "VALIDATION_ERROR");
  });
});

/* ---------- US09 – Nhân khẩu ---------- */

describe("NV2 service - US09 Quản lý nhân khẩu", () => {
  it("trẻ dưới 14 tuổi không có CCCD vẫn thêm được (AC3)", async (t) => {
    if (!needDb(t)) return;
    const h = await newHousehold();
    const child = await addMember(h.id, { age: 8, cccd: null, relationship: "Con" });
    assert.equal(child.identityNumber, null);
    assert.equal(child.isHouseholdHead, false);
  });

  it("từ 14 tuổi mà thiếu CCCD → 400", async (t) => {
    if (!needDb(t)) return;
    const h = await newHousehold();
    await rejectsWith(addMember(h.id, { age: 15, cccd: null, relationship: "Con" }), 400, "VALIDATION_ERROR");
  });

  it("CCCD trùng với người ở hộ khác → 409 DUPLICATE_IDENTITY_NUMBER (AC2)", async (t) => {
    if (!needDb(t)) return;
    const a = await newHousehold();
    const b = await newHousehold();
    const head = await prisma.nhanKhau.findUniqueOrThrow({ where: { id: a.headId } });
    await rejectsWith(addMember(b.id, { cccd: head.soCccd }), 409, "DUPLICATE_IDENTITY_NUMBER");
  });

  it("thêm người với quan hệ 'Chủ hộ' → 400, hộ vẫn chỉ có 1 chủ hộ (AC4)", async (t) => {
    if (!needDb(t)) return;
    const h = await newHousehold();
    await rejectsWith(addMember(h.id, { relationship: "chủ hộ" }), 400, "VALIDATION_ERROR");
    assert.equal(await prisma.nhanKhau.count({ where: { hoGiaDinhId: h.id, isChuHo: true } }), 1);
  });

  it("sửa quan hệ thành 'Chủ hộ', hoặc đổi quan hệ của chủ hộ → 400", async (t) => {
    if (!needDb(t)) return;
    const h = await newHousehold();
    const wife = await addMember(h.id);
    await rejectsWith(
      updateMember(wife.id, memberUpdateBody.parse({ relationshipToHead: "Chủ hộ" }), actorId),
      400,
      "VALIDATION_ERROR",
    );
    await rejectsWith(
      updateMember(h.headId, memberUpdateBody.parse({ relationshipToHead: "Chồng" }), actorId),
      400,
      "VALIDATION_ERROR",
    );
  });

  it("sửa CCCD trùng người khác → 409; giữ nguyên CCCD của chính mình thì được", async (t) => {
    if (!needDb(t)) return;
    const h = await newHousehold();
    const wife = await addMember(h.id);
    const head = await prisma.nhanKhau.findUniqueOrThrow({ where: { id: h.headId } });
    await rejectsWith(
      updateMember(wife.id, memberUpdateBody.parse({ identityNumber: head.soCccd }), actorId),
      409,
      "DUPLICATE_IDENTITY_NUMBER",
    );
    const same = await updateMember(wife.id, memberUpdateBody.parse({ identityNumber: wife.identityNumber }), actorId);
    assert.equal(same!.identityNumber, wife.identityNumber);
  });

  it("CSDL tự chặn hộ có 2 chủ hộ (index uq_nhan_khau_chu_ho)", async (t) => {
    if (!needDb(t)) return;
    const h = await newHousehold();
    const wife = await addMember(h.id);
    await assert.rejects(
      prisma.nhanKhau.update({ where: { id: wife.id }, data: { isChuHo: true } }),
      (e: { code?: string }) => e.code === "P2002",
    );
  });

  it("CSDL tự chặn 1 nhân khẩu có 2 tài khoản (index uq_tai_khoan_nhan_khau)", async (t) => {
    if (!needDb(t)) return;
    const h = await newHousehold();
    await newResidentAccount(h.id, h.headId);
    await assert.rejects(newResidentAccount(h.id, h.headId), (e: { code?: string }) => e.code === "P2002");
  });
});

/* ---------- US10 – Biến động nhân khẩu ---------- */

const event = (body: Record<string, unknown>) => memberEventCreateBody.parse({ eventDate: today(), note: "Test", ...body });

describe("NV2 service - US10 Biến động nhân khẩu", () => {
  it("thành viên chuyển đi → DA_CHUYEN_DI, không xóa, có lịch sử và người ghi nhận (AC1, AC2)", async (t) => {
    if (!needDb(t)) return;
    const h = await newHousehold();
    const wife = await addMember(h.id);
    const ev = await createMemberEvent(wife.id, event({ eventType: "CHUYEN_DI" }), actorId);
    assert.equal(ev.eventType, "CHUYEN_DI");
    assert.equal(ev.recordedBy, actorId);
    const row = await prisma.nhanKhau.findUniqueOrThrow({ where: { id: wife.id } });
    assert.equal(row.trangThai, "DA_CHUYEN_DI");
  });

  it("người đã chuyển đi thì không ghi biến động tiếp được → 400", async (t) => {
    if (!needDb(t)) return;
    const h = await newHousehold();
    const wife = await addMember(h.id);
    await createMemberEvent(wife.id, event({ eventType: "QUA_DOI" }), actorId);
    await rejectsWith(createMemberEvent(wife.id, event({ eventType: "CHUYEN_DI" }), actorId), 400, "VALIDATION_ERROR");
  });

  it("ngày biến động ở tương lai → 400", async (t) => {
    if (!needDb(t)) return;
    const h = await newHousehold();
    const wife = await addMember(h.id);
    await rejectsWith(
      createMemberEvent(wife.id, event({ eventType: "CHUYEN_DI", eventDate: shift(1) }), actorId),
      400,
      "VALIDATION_ERROR",
    );
  });

  it("chủ hộ chuyển đi mà không chọn chủ hộ mới → 409 HEAD_REPLACEMENT_REQUIRED (AC4)", async (t) => {
    if (!needDb(t)) return;
    const h = await newHousehold();
    await addMember(h.id);
    await rejectsWith(createMemberEvent(h.headId, event({ eventType: "CHUYEN_DI" }), actorId), 409, "HEAD_REPLACEMENT_REQUIRED");
    const head = await prisma.nhanKhau.findUniqueOrThrow({ where: { id: h.headId } });
    assert.equal(head.trangThai, "THUONG_TRU", "lỗi thì không được đổi gì");
  });

  it("chủ hộ mới phải cùng hộ và đang thường trú → 409", async (t) => {
    if (!needDb(t)) return;
    const h = await newHousehold();
    const other = await newHousehold();
    const away = await addMember(h.id);
    await createResidenceRecord(
      residenceRecordCreateBody.parse({
        type: "TAM_VANG",
        householdId: h.id,
        memberId: away.id,
        startDate: today(),
        endDate: shift(30),
        reason: "Đi công tác",
      }),
      actorId,
    );
    // Người khác hộ
    await rejectsWith(
      createMemberEvent(h.headId, event({ eventType: "CHUYEN_DI", newHeadMemberId: other.headId }), actorId),
      409,
      "HEAD_REPLACEMENT_REQUIRED",
    );
    // Người đang tạm vắng
    await rejectsWith(
      createMemberEvent(h.headId, event({ eventType: "CHUYEN_DI", newHeadMemberId: away.id }), actorId),
      409,
      "HEAD_REPLACEMENT_REQUIRED",
    );
  });

  it("chủ hộ qua đời + chọn chủ hộ mới: đổi chủ trong 1 transaction, hộ vẫn đúng 1 chủ hộ", async (t) => {
    if (!needDb(t)) return;
    const h = await newHousehold();
    const son = await addMember(h.id, { relationship: "Con" });
    const ev = await createMemberEvent(h.headId, event({ eventType: "QUA_DOI", newHeadMemberId: son.id }), actorId);
    assert.equal(ev.newHeadMemberId, son.id);

    const oldHead = await prisma.nhanKhau.findUniqueOrThrow({ where: { id: h.headId } });
    const newHead = await prisma.nhanKhau.findUniqueOrThrow({ where: { id: son.id } });
    assert.equal(oldHead.trangThai, "DA_QUA_DOI");
    assert.equal(oldHead.isChuHo, false);
    assert.equal(oldHead.quanHeChuHo, "Chủ hộ cũ");
    assert.equal(newHead.isChuHo, true);
    assert.equal(newHead.quanHeChuHo, "Chủ hộ");
    assert.equal(await prisma.nhanKhau.count({ where: { hoGiaDinhId: h.id, isChuHo: true } }), 1);
  });

  it("DOI_CHU_HO chỉ ghi cho chủ hộ hiện tại → 400 với thành viên thường", async (t) => {
    if (!needDb(t)) return;
    const h = await newHousehold();
    const wife = await addMember(h.id);
    await rejectsWith(
      createMemberEvent(wife.id, event({ eventType: "DOI_CHU_HO", newHeadMemberId: h.headId }), actorId),
      400,
      "VALIDATION_ERROR",
    );
  });

  it("người chuyển đi có tài khoản cư dân → tài khoản INACTIVE, mất hết phiên đăng nhập (PR #34)", async (t) => {
    if (!needDb(t)) return;
    const h = await newHousehold();
    const wife = await addMember(h.id);
    const accountId = await newResidentAccount(h.id, wife.id);
    const headAccountId = await newResidentAccount(h.id, h.headId);

    await createMemberEvent(wife.id, event({ eventType: "CHUYEN_DI" }), actorId);

    assert.deepEqual(await accountState(accountId), { status: "INACTIVE", sessions: 0 });
    assert.deepEqual(await accountState(headAccountId), { status: "ACTIVE", sessions: 1 }, "người khác trong hộ không bị ảnh hưởng");
  });
});

/* ---------- US11 – Tạm trú / tạm vắng ---------- */

const record = (body: Record<string, unknown>) =>
  residenceRecordCreateBody.parse({ startDate: today(), endDate: shift(30), reason: "Test", ...body });

describe("NV2 service - US11 Tạm trú / tạm vắng", () => {
  it("tạm vắng có hiệu lực hôm nay → nhân khẩu chuyển ngay sang TAM_VANG (AC1) và nằm trong currentOnly (AC4)", async (t) => {
    if (!needDb(t)) return;
    const h = await newHousehold();
    const wife = await addMember(h.id);
    const rec = await createResidenceRecord(record({ type: "TAM_VANG", householdId: h.id, memberId: wife.id }), actorId);
    assert.equal((await getMember(wife.id)).status, "TAM_VANG");

    const current = await listResidenceRecords(listResidenceRecordsQuery.parse({ currentOnly: "true", memberId: String(wife.id) }));
    assert.deepEqual(current.items.map((r) => r.id), [rec!.id]);
  });

  it("tạm vắng bắt đầu từ tương lai → chưa đổi trạng thái, không nằm trong currentOnly", async (t) => {
    if (!needDb(t)) return;
    const h = await newHousehold();
    const wife = await addMember(h.id);
    await createResidenceRecord(
      record({ type: "TAM_VANG", householdId: h.id, memberId: wife.id, startDate: shift(5), endDate: shift(10) }),
      actorId,
    );
    assert.equal((await getMember(wife.id)).status, "THUONG_TRU");
    const current = await listResidenceRecords(listResidenceRecordsQuery.parse({ currentOnly: "true", memberId: String(wife.id) }));
    assert.equal(current.total, 0);
  });

  it("hai lần tạm vắng chồng thời gian → 400", async (t) => {
    if (!needDb(t)) return;
    const h = await newHousehold();
    const wife = await addMember(h.id);
    await createResidenceRecord(record({ type: "TAM_VANG", householdId: h.id, memberId: wife.id }), actorId);
    await rejectsWith(
      createResidenceRecord(
        record({ type: "TAM_VANG", householdId: h.id, memberId: wife.id, startDate: shift(10), endDate: shift(40) }),
        actorId,
      ),
      400,
      "VALIDATION_ERROR",
    );
  });

  it("người tạm trú mới đến (newPerson) → tạo nhân khẩu TAM_TRU, không phải chủ hộ (AC3)", async (t) => {
    if (!needDb(t)) return;
    const h = await newHousehold();
    const rec = await createResidenceRecord(
      record({
        type: "TAM_TRU",
        householdId: h.id,
        newPerson: { fullName: "Người Tạm Trú", dateOfBirth: yearsAgo(25), gender: "Nam", identityNumber: nextCccd() },
        destinationOrPermanentAddress: "Nam Định",
      }),
      actorId,
    );
    const person = await prisma.nhanKhau.findUniqueOrThrow({ where: { id: rec!.memberId } });
    assert.equal(person.hoGiaDinhId, h.id);
    assert.equal(person.trangThai, "TAM_TRU");
    assert.equal(person.isChuHo, false);
    assert.equal(person.quanHeChuHo, "Người tạm trú");
  });

  it("người tạm trú mới nhưng CCCD đã có trong hệ thống → 409, không tạo nhân khẩu", async (t) => {
    if (!needDb(t)) return;
    const h = await newHousehold();
    const head = await prisma.nhanKhau.findUniqueOrThrow({ where: { id: h.headId } });
    const before = await prisma.nhanKhau.count({ where: { hoGiaDinhId: h.id } });
    await rejectsWith(
      createResidenceRecord(
        record({
          type: "TAM_TRU",
          householdId: h.id,
          newPerson: { fullName: "Trùng", dateOfBirth: yearsAgo(25), gender: "Nam", identityNumber: head.soCccd },
        }),
        actorId,
      ),
      409,
      "DUPLICATE_IDENTITY_NUMBER",
    );
    assert.equal(await prisma.nhanKhau.count({ where: { hoGiaDinhId: h.id } }), before);
  });

  it("người thường trú không đăng ký tạm trú tại chính hộ mình → 400", async (t) => {
    if (!needDb(t)) return;
    const h = await newHousehold();
    await rejectsWith(
      createResidenceRecord(record({ type: "TAM_TRU", householdId: h.id, memberId: h.headId }), actorId),
      400,
      "VALIDATION_ERROR",
    );
  });
});
