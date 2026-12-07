import { Router } from "express";
import { requireRoles } from "../../middleware/auth.js";
import { parse } from "../../middleware/validate.js";
import { idParam } from "../../lib/schemas.js";
import { dueNotificationsBody, generateDuesBody, listDuesQuery } from "./dues.schema.js";
import * as dues from "./dues.service.js";

export const duesRouter = Router();

const canRead = requireRoles("ADMIN", "KE_TOAN", "TRUONG_BQT");
const canWrite = requireRoles("KE_TOAN", "ADMIN");

duesRouter.get("/", canRead, async (req, res) => {
  res.json(await dues.listDues(parse(listDuesQuery, req.query)));
});

// Idempotent: 201 khi có khoản mới, 200 khi kỳ đã lập đầy đủ từ trước.
duesRouter.post("/", canWrite, async (req, res) => {
  const result = await dues.generateDues(parse(generateDuesBody, req.body), req.user!.id);
  res.status(result.createdCount > 0 ? 201 : 200).json(result);
});

duesRouter.post("/notifications", canWrite, async (req, res) => {
  res.json(await dues.createDueNotifications(parse(dueNotificationsBody, req.body)));
});

duesRouter.get("/:dueId", canRead, async (req, res) => {
  res.json(await dues.getDue(parse(idParam, req.params.dueId, "dueId")));
});
