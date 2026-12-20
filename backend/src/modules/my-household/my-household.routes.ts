import { Router } from "express";
import { requireRoles } from "../../middleware/auth.js";
import { parse } from "../../middleware/validate.js";
import { listDues } from "../dues/dues.service.js";
import { listReceipts } from "../receipts/receipts.service.js";
import { myDuesQuery, myReceiptsQuery } from "./my-household.schema.js";
import { getMyHousehold, householdIdOf } from "./my-household.service.js";

/** Cổng cư dân: chỉ đọc, chỉ dữ liệu của hộ gắn với tài khoản. */
export const myHouseholdRouter = Router();

const residentOnly = requireRoles("CU_DAN");

myHouseholdRouter.get("/", residentOnly, async (req, res) => {
  res.json(await getMyHousehold(await householdIdOf(req.user!.id)));
});

myHouseholdRouter.get("/dues", residentOnly, async (req, res) => {
  const q = parse(myDuesQuery, req.query);
  res.json(await listDues({ ...q, householdId: await householdIdOf(req.user!.id) }));
});

myHouseholdRouter.get("/receipts", residentOnly, async (req, res) => {
  const q = parse(myReceiptsQuery, req.query);
  res.json(await listReceipts({ ...q, householdId: await householdIdOf(req.user!.id) }));
});
