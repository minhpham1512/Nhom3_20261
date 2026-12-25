import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { campaignCreateBody, listCampaignsQuery } from "../src/modules/campaigns/campaigns.schema.js";
import {
  contributionCancelBody,
  contributionCreateBody,
} from "../src/modules/contributions/contributions.schema.js";
import {
  UNIT_OF,
  feeCreateBody,
  feeStatusBody,
  feeUpdateBody,
} from "../src/modules/fees/fees.schema.js";
import {
  listUtilityChargesQuery,
  utilityChargesBody,
  utilityDueDateBody,
} from "../src/modules/utilities/utilities.schema.js";
import {
  listVehiclesQuery,
  normalizePlate,
  plateNumber,
  vehicleCancelBody,
  vehicleCreateBody,
} from "../src/modules/vehicles/vehicles.schema.js";

describe("EP03 - Khoản thu & đơn giá (fees.schema)", () => {
  const baseFee = {
    name: "Phí quản lý",
    type: "BAT_BUOC" as const,
    category: "SERVICE_FEE" as const,
    billingCycle: "MONTHLY" as const,
    effectiveFrom: "2026-01-01",
  };

  it("hỗ trợ hợp lệ 3 cách tính THEO_DIEN_TICH, THEO_SO_XE, NHAP_TAY", () => {
    assert.equal(
      feeCreateBody.safeParse({
        ...baseFee,
        calculationMethod: "THEO_DIEN_TICH",
        unitPrice: 7000,
        unit: UNIT_OF.THEO_DIEN_TICH,
      }).success,
      true,
    );
    assert.equal(
      feeCreateBody.safeParse({
        ...baseFee,
        name: "Phí gửi xe máy",
        category: "OTHER",
        calculationMethod: "THEO_SO_XE",
        vehicleType: "XE_MAY",
        unitPrice: 80000,
        unit: UNIT_OF.THEO_SO_XE,
      }).success,
      true,
    );
    assert.equal(
      feeCreateBody.safeParse({
        ...baseFee,
        name: "Tiền điện",
        category: "OTHER",
        calculationMethod: "NHAP_TAY",
        unit: UNIT_OF.NHAP_TAY,
      }).success,
      true,
    );
  });

  it("ràng buộc vehicleType, unitPrice, unit và SERVICE_FEE đúng quy tắc", () => {
    // THEO_SO_XE thiếu vehicleType
    assert.equal(
      feeCreateBody.safeParse({
        ...baseFee,
        category: "OTHER",
        calculationMethod: "THEO_SO_XE",
        unitPrice: 80000,
      }).success,
      false,
    );
    // THEO_DIEN_TICH lại gửi vehicleType
    assert.equal(
      feeCreateBody.safeParse({
        ...baseFee,
        calculationMethod: "THEO_DIEN_TICH",
        vehicleType: "O_TO",
        unitPrice: 7000,
      }).success,
      false,
    );
    // THEO_DIEN_TICH thiếu unitPrice
    assert.equal(
      feeCreateBody.safeParse({
        ...baseFee,
        calculationMethod: "THEO_DIEN_TICH",
      }).success,
      false,
    );
    // NHAP_TAY có unitPrice > 0
    assert.equal(
      feeCreateBody.safeParse({
        ...baseFee,
        category: "OTHER",
        calculationMethod: "NHAP_TAY",
        unitPrice: 10000,
      }).success,
      false,
    );
    // Sai đơn vị tính
    assert.equal(
      feeCreateBody.safeParse({
        ...baseFee,
        calculationMethod: "THEO_DIEN_TICH",
        unitPrice: 7000,
        unit: "VND/xe/thang",
      }).success,
      false,
    );
    // SERVICE_FEE nhưng không phải THEO_DIEN_TICH
    assert.equal(
      feeCreateBody.safeParse({
        ...baseFee,
        category: "SERVICE_FEE",
        calculationMethod: "NHAP_TAY",
      }).success,
      false,
    );
  });

  it("feeUpdateBody yêu cầu >= 1 trường và bắt buộc effectiveFrom khi đổi unitPrice", () => {
    assert.equal(feeUpdateBody.safeParse({}).success, false);
    assert.equal(feeUpdateBody.safeParse({ unitPrice: 8000 }).success, false);
    assert.equal(
      feeUpdateBody.safeParse({ unitPrice: 8000, effectiveFrom: "2026-07-01" }).success,
      true,
    );
    assert.equal(feeUpdateBody.safeParse({ name: "Phí quản lý mới" }).success, true);
  });

  it("feeStatusBody chỉ nhận HOAT_DONG hoặc NGUNG_AP_DUNG", () => {
    assert.equal(feeStatusBody.safeParse({ status: "HOAT_DONG" }).success, true);
    assert.equal(feeStatusBody.safeParse({ status: "NGUNG_AP_DUNG" }).success, true);
    assert.equal(feeStatusBody.safeParse({ status: "DELETED" }).success, false);
  });
});

describe("EP03 - Quản lý phương tiện (vehicles.schema)", () => {
  it("normalizePlate và plateNumber chuẩn hóa biển số và kiểm tra độ dài 4-20", () => {
    assert.equal(normalizePlate("29a-123.45"), "29A12345");
    assert.equal(plateNumber.parse("29a 123.45"), "29A12345");
    assert.equal(plateNumber.safeParse("29-A").success, false);
    assert.equal(plateNumber.safeParse("A".repeat(21)).success, false);
  });

  it("vehicleCreateBody, vehicleCancelBody và listVehiclesQuery hoạt động đúng", () => {
    const created = vehicleCreateBody.parse({
      householdId: 1,
      plateNumber: "30f-999.88",
      vehicleType: "O_TO",
      registeredAt: "2026-05-01",
    });
    assert.equal(created.plateNumber, "30F99988");
    assert.equal(vehicleCancelBody.safeParse({}).success, true);
    assert.equal(vehicleCancelBody.safeParse({ cancelledAt: "2026-11-30" }).success, true);

    assert.equal(listVehiclesQuery.parse({ search: " 12a05 " }).search, "12a05");
    assert.equal(listVehiclesQuery.safeParse({ search: "x".repeat(51) }).success, false);
    const q = listVehiclesQuery.parse({ active: "true", plateNumber: "30f-99" });
    assert.equal(q.active, true);
    assert.equal(q.plateNumber, "30F99");
  });
});

describe("EP03 - Khoản nhập tay điện/nước/internet (utilities.schema)", () => {
  it("listUtilityChargesQuery bắt buộc month đúng định dạng", () => {
    assert.equal(listUtilityChargesQuery.safeParse({ month: "2026-11" }).success, true);
    assert.equal(listUtilityChargesQuery.safeParse({}).success, false);
  });

  it("utilityChargesBody cho phép amount=0, chặn hộ trùng, số âm/thực và dueDate trước kỳ", () => {
    assert.equal(
      utilityChargesBody.safeParse({
        month: "2026-11",
        feeId: 3,
        dueDate: "2026-11-25",
        items: [
          { householdId: 1, amount: 0 },
          { householdId: 2, amount: 350000 },
        ],
      }).success,
      true,
    );
    // Trùng householdId
    assert.equal(
      utilityChargesBody.safeParse({
        month: "2026-11",
        feeId: 3,
        items: [
          { householdId: 1, amount: 100000 },
          { householdId: 1, amount: 200000 },
        ],
      }).success,
      false,
    );
    // dueDate trước kỳ
    assert.equal(
      utilityChargesBody.safeParse({
        month: "2026-11",
        feeId: 3,
        dueDate: "2026-10-31",
        items: [{ householdId: 1, amount: 100000 }],
      }).success,
      false,
    );
    // Số tiền âm hoặc số thực
    assert.equal(
      utilityChargesBody.safeParse({
        month: "2026-11",
        feeId: 3,
        items: [{ householdId: 1, amount: -500 }],
      }).success,
      false,
    );
    assert.equal(
      utilityChargesBody.safeParse({
        month: "2026-11",
        feeId: 3,
        items: [{ householdId: 1, amount: 100.5 }],
      }).success,
      false,
    );
  });

  it("utilityDueDateBody từ chối dueDate trước month", () => {
    assert.equal(
      utilityDueDateBody.safeParse({ month: "2026-11", dueDate: "2026-12-05" }).success,
      true,
    );
    assert.equal(
      utilityDueDateBody.safeParse({ month: "2026-11", dueDate: "2026-10-30" }).success,
      false,
    );
  });
});

describe("EP03 - Đợt đóng góp & khoản đóng góp (campaigns & contributions)", () => {
  it("campaignCreateBody yêu cầu endDate >= startDate", () => {
    assert.equal(
      campaignCreateBody.safeParse({
        name: "Ủng hộ đồng bào lũ lụt",
        startDate: "2026-10-01",
        endDate: "2026-10-31",
      }).success,
      true,
    );
    assert.equal(
      campaignCreateBody.safeParse({
        name: "Đợt sai ngày",
        startDate: "2026-11-01",
        endDate: "2026-10-31",
      }).success,
      false,
    );
    assert.equal(listCampaignsQuery.parse({ status: "OPEN" }).status, "OPEN");
  });

  it("contributionCreateBody kiểm tra amount >= 1 và receivedAt ISO 8601 có offset", () => {
    assert.equal(
      contributionCreateBody.safeParse({
        campaignId: 1,
        householdId: 2,
        amount: 500000,
        receivedAt: "2026-10-15T09:30:00+07:00",
      }).success,
      true,
    );
    assert.equal(
      contributionCreateBody.safeParse({
        campaignId: 1,
        householdId: 2,
        amount: 0,
      }).success,
      false,
    );
    assert.equal(
      contributionCreateBody.safeParse({
        campaignId: 1,
        householdId: 2,
        amount: 500000,
        receivedAt: "2026-10-15",
      }).success,
      false,
    );
  });

  it("contributionCancelBody bắt buộc lý do hủy", () => {
    assert.equal(contributionCancelBody.safeParse({ reason: "Nhập nhầm số tiền" }).success, true);
    assert.equal(contributionCancelBody.safeParse({ reason: "   " }).success, false);
  });
});
