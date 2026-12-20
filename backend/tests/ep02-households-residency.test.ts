import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  apartmentCode,
  areaM2,
  householdCreateBody,
  householdUpdateBody,
  identityNumber,
  listHouseholdsQuery,
  memberCreateBody,
  memberUpdateBody,
} from "../src/modules/households/households.schema.js";
import { IMPORT_COLUMNS, REQUIRED_COLUMNS, headerKey } from "../src/modules/imports/import-template.js";
import {
  listResidenceRecordsQuery,
  memberEventCreateBody,
  residenceRecordCreateBody,
} from "../src/modules/residency/residency.schema.js";
import { searchQuery } from "../src/modules/search/search.schema.js";

describe("EP02 - Hộ gia đình & nhân khẩu (households.schema)", () => {
  it("apartmentCode tự động trim và viết hoa", () => {
    assert.equal(apartmentCode.parse(" 12a05 "), "12A05");
    assert.equal(apartmentCode.safeParse("   ").success, false);
    assert.equal(apartmentCode.safeParse("A".repeat(21)).success, false);
  });

  it("identityNumber chỉ chấp nhận đúng 9 hoặc 12 chữ số", () => {
    assert.equal(identityNumber.parse(" 012345678 "), "012345678");
    assert.equal(identityNumber.parse("001200012345"), "001200012345");
    assert.equal(identityNumber.safeParse("1234567890").success, false);
    assert.equal(identityNumber.safeParse("00120001234a").success, false);
  });

  it("areaM2 chấp nhận tối đa 2 chữ số thập phân và xử lý sai số số thực", () => {
    assert.equal(areaM2.safeParse(72.55).success, true);
    assert.equal(areaM2.safeParse(100).success, true);
    assert.equal(areaM2.safeParse(0).success, false);
    assert.equal(areaM2.safeParse(-10).success, false);
    assert.equal(areaM2.safeParse(72.555).success, false);
  });

  it("listHouseholdsQuery áp dụng giá trị mặc định status=DANG_O", () => {
    const parsed = listHouseholdsQuery.parse({});
    assert.equal(parsed.status, "DANG_O");
    assert.equal(parsed.page, 1);
    assert.equal(parsed.pageSize, 20);
  });

  it("householdCreateBody dùng strict mode và kiểm tra chủ hộ", () => {
    const valid = {
      apartmentCode: "10b02",
      areaM2: 68.5,
      moveInDate: "2025-01-15",
      headMember: {
        fullName: "Nguyễn Văn An",
        dateOfBirth: "1985-05-10",
        gender: "Nam",
        identityNumber: "001085012345",
      },
    };
    const parsed = householdCreateBody.parse(valid);
    assert.equal(parsed.apartmentCode, "10B02");
    assert.equal(householdCreateBody.safeParse({ ...valid, extra: 1 }).success, false);
  });

  it("householdUpdateBody yêu cầu gửi ít nhất một trường", () => {
    assert.equal(householdUpdateBody.safeParse({}).success, false);
    assert.equal(householdUpdateBody.safeParse({ areaM2: 80.25 }).success, true);
  });

  it("memberCreateBody hỗ trợ tùy chọn registrationEvent", () => {
    const base = {
      fullName: "Trần Thị Bình",
      dateOfBirth: "2024-03-01",
      gender: "Nữ",
      relationshipToHead: "Con",
    };
    assert.equal(memberCreateBody.safeParse(base).success, true);
    assert.equal(
      memberCreateBody.safeParse({
        ...base,
        registrationEvent: { eventType: "SINH_MOI", eventDate: "2024-03-01" },
      }).success,
      true,
    );
    assert.equal(
      memberCreateBody.safeParse({
        ...base,
        registrationEvent: { eventType: "CHUYEN_DI", eventDate: "2024-03-01" },
      }).success,
      false,
    );
  });

  it("memberUpdateBody cho phép xóa CCCD bằng null nhưng chặn object rỗng", () => {
    assert.equal(memberUpdateBody.safeParse({}).success, false);
    assert.equal(memberUpdateBody.safeParse({ identityNumber: null }).success, true);
    assert.equal(memberUpdateBody.safeParse({ identityNumber: "12345" }).success, false);
  });
});

describe("EP02 - Biến động nhân khẩu & tạm trú/tạm vắng (residency.schema)", () => {
  it("memberEventCreateBody chỉ nhận CHUYEN_DI, QUA_DOI, DOI_CHU_HO và bắt buộc ghi chú", () => {
    assert.equal(
      memberEventCreateBody.safeParse({
        eventType: "CHUYEN_DI",
        eventDate: "2026-10-01",
        note: "Chuyển sang tỉnh khác",
      }).success,
      true,
    );
    assert.equal(
      memberEventCreateBody.safeParse({
        eventType: "DOI_CHU_HO",
        eventDate: "2026-10-01",
        note: "Chuyển quyền chủ hộ",
        newHeadMemberId: 2,
      }).success,
      true,
    );
    assert.equal(
      memberEventCreateBody.safeParse({
        eventType: "SINH_MOI",
        eventDate: "2026-10-01",
        note: "Không hợp lệ",
      }).success,
      false,
    );
    assert.equal(
      memberEventCreateBody.safeParse({
        eventType: "CHUYEN_DI",
        eventDate: "2026-10-01",
        note: "   ",
      }).success,
      false,
    );
  });

  it("listResidenceRecordsQuery áp dụng mặc định currentOnly=false", () => {
    const parsed = listResidenceRecordsQuery.parse({});
    assert.equal(parsed.currentOnly, false);
    assert.equal(parsed.page, 1);
  });

  it("residenceRecordCreateBody kiểm tra XOR memberId/newPerson, TAM_VANG và khoảng ngày", () => {
    const base = {
      type: "TAM_TRU",
      householdId: 1,
      startDate: "2026-11-01",
      endDate: "2026-12-01",
      reason: "Công tác",
    };
    const newPerson = {
      fullName: "Lê Văn Cường",
      dateOfBirth: "1995-02-14",
      gender: "Nam",
      identityNumber: "001095001234",
    };

    assert.equal(residenceRecordCreateBody.safeParse({ ...base, memberId: 5 }).success, true);
    assert.equal(residenceRecordCreateBody.safeParse({ ...base, newPerson }).success, true);
    // Cả hai hoặc không có cái nào đều bị từ chối
    assert.equal(residenceRecordCreateBody.safeParse(base).success, false);
    assert.equal(residenceRecordCreateBody.safeParse({ ...base, memberId: 5, newPerson }).success, false);
    // Tạm vắng không nhận newPerson
    assert.equal(
      residenceRecordCreateBody.safeParse({ ...base, type: "TAM_VANG", newPerson }).success,
      false,
    );
    // Ngày kết thúc trước ngày bắt đầu
    assert.equal(
      residenceRecordCreateBody.safeParse({
        ...base,
        memberId: 5,
        startDate: "2026-12-02",
        endDate: "2026-12-01",
      }).success,
      false,
    );
  });
});

describe("EP02 - Tìm kiếm & file mẫu nhập Excel", () => {
  it("searchQuery yêu cầu từ khóa không rỗng và mặc định type=ALL", () => {
    assert.equal(searchQuery.safeParse({ q: "   " }).success, false);
    const parsed = searchQuery.parse({ q: " 12A05 " });
    assert.equal(parsed.q, "12A05");
    assert.equal(parsed.type, "ALL");
  });

  it("headerKey chuẩn hóa tiêu đề tiếng Việt bỏ dấu, đ/Đ và ký tự đặc biệt", () => {
    assert.equal(headerKey("Diện tích (m²)"), "dientichm2");
    assert.equal(headerKey("Ngày chuyển đến"), "ngaychuyenden");
    assert.equal(headerKey("ĐỊA CHỈ"), "diachi");
    assert.equal(headerKey("Số CCCD"), "socccd");
  });

  it("REQUIRED_COLUMNS khớp đầy đủ khóa của IMPORT_COLUMNS", () => {
    assert.deepEqual(REQUIRED_COLUMNS, Object.keys(IMPORT_COLUMNS));
  });
});
