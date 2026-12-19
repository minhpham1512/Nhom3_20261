import { Router } from "express";
import { requireRoles } from "../../middleware/auth.js";
import { parse } from "../../middleware/validate.js";
import { listUtilityChargesQuery, utilityChargesBody } from "./utilities.schema.js";
import * as utilities from "./utilities.service.js";

// Quyền theo x-roles trong doc/swagger.yaml (US30).
const canRead = requireRoles("ADMIN", "KE_TOAN", "TRUONG_BQT");
const canWrite = requireRoles("KE_TOAN", "ADMIN");

export const utilityChargesRouter = Router();

utilityChargesRouter.get("/", canRead, async (req, res) => {
  res.json(await utilities.listUtilityCharges(parse(listUtilityChargesQuery, req.query)));
});

utilityChargesRouter.post("/", canWrite, async (req, res) => {
  const result = await utilities.saveUtilityCharges(parse(utilityChargesBody, req.body), req.user!.id);
  res.status(result.createdCount > 0 ? 201 : 200).json(result);
});
