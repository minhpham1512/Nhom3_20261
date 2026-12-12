import { Router } from "express";
import { requireRoles } from "../../middleware/auth.js";
import { parse } from "../../middleware/validate.js";
import { AppError } from "../../lib/errors.js";
import { idParam } from "../../lib/schemas.js";
import {
  householdReceiptHistoryQuery,
  listReceiptsQuery,
  printQuery,
  receiptCancelBody,
  receiptCreateBody,
} from "./receipts.schema.js";
import * as receipts from "./receipts.service.js";
import { renderReceiptHtml } from "./receipts.print.js";

export const receiptsRouter = Router();

const canRead = requireRoles("ADMIN", "KE_TOAN", "TRUONG_BQT");
const canWrite = requireRoles("KE_TOAN", "ADMIN");

// Gắn tại /api/households, sau householdsRouter: GET /api/households/:householdId/receipts (US24)
export const householdReceiptsRouter = Router();

householdReceiptsRouter.get("/:householdId/receipts", canRead, async (req, res) => {
  const householdId = parse(idParam, req.params.householdId, "householdId");
  res.json(await receipts.listHouseholdReceiptHistory(householdId, parse(householdReceiptHistoryQuery, req.query)));
});

receiptsRouter.get("/", canRead, async (req, res) => {
  res.json(await receipts.listReceipts(parse(listReceiptsQuery, req.query)));
});

receiptsRouter.post("/", canWrite, async (req, res) => {
  const receipt = await receipts.createReceipt(parse(receiptCreateBody, req.body), req.user!.id);
  res.status(201).json(receipt);
});

receiptsRouter.get("/:receiptId", canRead, async (req, res) => {
  res.json(await receipts.getReceipt(parse(idParam, req.params.receiptId, "receiptId")));
});

// GET có tác dụng phụ (tăng printCount) nên cấm trình duyệt/proxy lưu cache.
receiptsRouter.get("/:receiptId/print", canRead, async (req, res) => {
  const id = parse(idParam, req.params.receiptId, "receiptId");
  const { format } = parse(printQuery, req.query);
  if (format === "pdf") {
    // Bản triển khai này chỉ xuất HTML; người dùng in ra PDF bằng chức năng in của trình duyệt.
    throw new AppError(400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.", {
      fields: [{ field: "format", message: "Chưa hỗ trợ PDF, dùng format=html rồi in từ trình duyệt." }],
    });
  }
  const receipt = await receipts.recordPrint(id);
  res.set("Cache-Control", "no-store").type("html").send(renderReceiptHtml(receipt));
});

receiptsRouter.post("/:receiptId/cancel", canWrite, async (req, res) => {
  const id = parse(idParam, req.params.receiptId, "receiptId");
  const { reason } = parse(receiptCancelBody, req.body);
  res.json(await receipts.cancelReceipt(id, reason, req.user!.id));
});
