import { Router } from "express";
import { requireRoles } from "../../middleware/auth.js";
import { parse } from "../../middleware/validate.js";
import { idParam } from "../../lib/schemas.js";
import { contributionCancelBody, contributionCreateBody, listContributionsQuery } from "./contributions.schema.js";
import * as contributions from "./contributions.service.js";

export const contributionsRouter = Router();

// Quyền theo x-roles trong doc/swagger.yaml (US19).
const canRead = requireRoles("ADMIN", "KE_TOAN", "TRUONG_BQT");
const canWrite = requireRoles("KE_TOAN", "ADMIN");

contributionsRouter.get("/", canRead, async (req, res) => {
  res.json(await contributions.listContributions(parse(listContributionsQuery, req.query)));
});

contributionsRouter.post("/", canWrite, async (req, res) => {
  const row = await contributions.createContribution(parse(contributionCreateBody, req.body), req.user!.id);
  res.status(201).json(row);
});

contributionsRouter.get("/:contributionId", canRead, async (req, res) => {
  res.json(await contributions.getContribution(parse(idParam, req.params.contributionId, "contributionId")));
});

contributionsRouter.post("/:contributionId/cancel", canWrite, async (req, res) => {
  const id = parse(idParam, req.params.contributionId, "contributionId");
  const { reason } = parse(contributionCancelBody, req.body);
  res.json(await contributions.cancelContribution(id, reason, req.user!.id));
});
