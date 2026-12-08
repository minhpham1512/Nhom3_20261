import { Router } from "express";
import { requireRoles } from "../../middleware/auth.js";
import { parse } from "../../middleware/validate.js";
import { statsQuery } from "./stats.schema.js";
import { getStatistics } from "./stats.service.js";

export const statsRouter = Router();

statsRouter.get("/", requireRoles("ADMIN", "KE_TOAN", "TRUONG_BQT"), async (req, res) => {
  res.json(await getStatistics(parse(statsQuery, req.query)));
});
