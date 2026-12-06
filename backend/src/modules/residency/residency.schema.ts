import { z } from "zod";
import { boolQuery, dateString } from "../../lib/schemas.js";
import { pageQuery } from "../../lib/pagination.js";
import { fullName, gender, identityNumber } from "../households/households.schema.js";

/* ---------- Biến động nhân khẩu (US10) ---------- */

export const memberEventCreateBody = z
  .object({
    // SINH_MOI, CHUYEN_DEN ghi khi thêm nhân khẩu (registrationEvent), không qua endpoint này
    eventType: z.enum(["CHUYEN_DI", "QUA_DOI", "DOI_CHU_HO"]),
    eventDate: dateString,
    note: z.string().trim().min(1, "Ghi chú không được để trống.").max(500, "Ghi chú tối đa 500 ký tự."),
    newHeadMemberId: z.number().int().min(1).optional(),
  })
  .strict();

/* ---------- Tạm trú, tạm vắng (US11) ---------- */

export const residenceType = z.enum(["TAM_TRU", "TAM_VANG"]);

export const listResidenceRecordsQuery = z.object({
  type: residenceType.optional(),
  householdId: z.coerce.number().int().min(1).optional(),
  memberId: z.coerce.number().int().min(1).optional(),
  currentOnly: boolQuery.default("false"),
  ...pageQuery,
});

const newPerson = z
  .object({
    fullName,
    dateOfBirth: dateString,
    gender,
    identityNumber: identityNumber.optional(),
  })
  .strict();

export const residenceRecordCreateBody = z
  .object({
    type: residenceType,
    householdId: z.number().int().min(1),
    memberId: z.number().int().min(1).optional(),
    newPerson: newPerson.optional(),
    startDate: dateString,
    endDate: dateString,
    reason: z.string().trim().min(1, "Lý do không được để trống.").max(1000),
    destinationOrPermanentAddress: z.string().trim().max(500).optional(),
  })
  .strict()
  .superRefine((b, ctx) => {
    if ((b.memberId === undefined) === (b.newPerson === undefined)) {
      ctx.addIssue({ code: "custom", path: ["memberId"], message: "Gửi đúng một trong hai: memberId hoặc newPerson." });
    }
    if (b.type === "TAM_VANG" && b.newPerson) {
      ctx.addIssue({ code: "custom", path: ["newPerson"], message: "Tạm vắng chỉ dùng cho nhân khẩu đã có hồ sơ." });
    }
    if (b.endDate < b.startDate) {
      ctx.addIssue({ code: "custom", path: ["endDate"], message: "Ngày kết thúc không được trước ngày bắt đầu." });
    }
  });
