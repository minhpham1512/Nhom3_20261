import { Router } from "express";
import { requireRoles } from "../../middleware/auth.js";
import { parse } from "../../middleware/validate.js";
import { listUtilityChargesQuery, utilityChargesBody, utilityDueDateBody } from "./utilities.schema.js";
import * as utilities from "./utilities.service.js";

// Quyền theo x-roles trong doc/swagger.yaml (US30).
const canRead = requireRoles("ADMIN", "KE_TOAN", "TRUONG_BQT");
const canWrite = requireRoles("KE_TOAN");

export const utilityChargesRouter = Router();

utilityChargesRouter.get("/", canRead, async (req, res) => {
  res.json(await utilities.listUtilityCharges(parse(listUtilityChargesQuery, req.query)));
});

utilityChargesRouter.post("/", canWrite, async (req, res) => {
  const result = await utilities.saveUtilityCharges(parse(utilityChargesBody, req.body), req.user!.id);
  res.status(result.createdCount > 0 ? 201 : 200).json(result);
});

utilityChargesRouter.patch("/due-date", canWrite, async (req, res) => {
  res.json(await utilities.changeUtilityDueDate(parse(utilityDueDateBody, req.body), req.user!.id));
});
