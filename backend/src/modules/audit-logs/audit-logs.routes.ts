import { Router } from "express";
import { requireRoles } from "../../middleware/auth.js";
import { parse } from "../../middleware/validate.js";
import { listAuditLogsQuery } from "./audit-logs.schema.js";
import * as auditLogs from "./audit-logs.service.js";

export const auditLogsRouter = Router();

// Theo doc/swagger.yaml (US06): Trưởng BQT tra cứu nhật ký thao tác, chỉ đọc.
auditLogsRouter.get("/", requireRoles("TRUONG_BQT"), async (req, res) => {
  res.json(await auditLogs.listAuditLogs(parse(listAuditLogsQuery, req.query)));
});
