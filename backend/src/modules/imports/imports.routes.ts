import { Router, type RequestHandler } from "express";
import multer from "multer";
import { z } from "zod";
import { requireRoles } from "../../middleware/auth.js";
import { parse } from "../../middleware/validate.js";
import { boolQuery } from "../../lib/schemas.js";
import { fieldError } from "../households/households.service.js";
import { importHouseholdsAndMembers } from "./imports.service.js";

export const importsRouter = Router();

const MAX_FILE_BYTES = 5 * 1024 * 1024;

// Giữ file trong bộ nhớ (không ghi ra đĩa): file mẫu chỉ vài trăm KB.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_FILE_BYTES, files: 1 } }).single("file");

/** Nhận file multipart ở trường "file"; lỗi của multer đổi thành VALIDATION_ERROR của swagger. */
const receiveFile: RequestHandler = (req, res, next) => {
  upload(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      next(fieldError("file", err.code === "LIMIT_FILE_SIZE" ? "File tối đa 5 MB." : "Chỉ gửi một file ở trường file."));
      return;
    }
    next(err);
  });
};

const importBody = z.object({ dryRun: boolQuery.optional() });

// US13: kiểm tra quyền trước khi nhận file, để vai trò không được phép không tải file lên.
importsRouter.post("/households-members", requireRoles("CAN_BO_CU_DAN", "ADMIN"), receiveFile, async (req, res) => {
  if (!req.file) throw fieldError("file", "Vui lòng chọn file Excel (.xlsx).");
  const { dryRun = false } = parse(importBody, req.body ?? {});
  res.json(await importHouseholdsAndMembers(req.file.buffer, dryRun, req.user!.id));
});
