import { Router } from "express";
import { requireRoles } from "../../middleware/auth.js";
import { parse } from "../../middleware/validate.js";
import { listDebtsQuery } from "./debts.schema.js";
import * as debts from "./debts.service.js";

export const debtsRouter = Router();

debtsRouter.get("/", requireRoles("ADMIN", "KE_TOAN", "TRUONG_BQT"), async (req, res) => {
  res.json(await debts.listDebts(parse(listDebtsQuery, req.query)));
});
