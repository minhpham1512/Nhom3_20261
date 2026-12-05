import { Router } from "express";
import { requireRoles } from "../../middleware/auth.js";
import { parse } from "../../middleware/validate.js";
import { idParam } from "../../lib/schemas.js";
import {
  householdCreateBody,
  householdUpdateBody,
  listHouseholdsQuery,
  memberCreateBody,
  memberUpdateBody,
} from "./households.schema.js";
import * as households from "./households.service.js";

// Quyền theo x-roles trong doc/swagger.yaml (US07–US09).
const canReadHouseholds = requireRoles("ADMIN", "KE_TOAN", "CAN_BO_CU_DAN", "TRUONG_BQT");
// Kế toán không xem danh sách nhân khẩu (CCCD, ngày sinh).
const canReadMembers = requireRoles("ADMIN", "CAN_BO_CU_DAN", "TRUONG_BQT");
const canWrite = requireRoles("CAN_BO_CU_DAN", "ADMIN");

/* ---------- /api/households ---------- */

export const householdsRouter = Router();

householdsRouter.get("/", canReadHouseholds, async (req, res) => {
  res.json(await households.listHouseholds(parse(listHouseholdsQuery, req.query)));
});

householdsRouter.post("/", canWrite, async (req, res) => {
  const created = await households.createHousehold(parse(householdCreateBody, req.body), req.user!.id);
  res.status(201).json(created);
});

householdsRouter.get("/:householdId", canReadHouseholds, async (req, res) => {
  const id = parse(idParam, req.params.householdId, "householdId");
  res.json(await households.getHousehold(id, req.user!.role));
});

householdsRouter.patch("/:householdId", canWrite, async (req, res) => {
  const id = parse(idParam, req.params.householdId, "householdId");
  res.json(await households.updateHousehold(id, parse(householdUpdateBody, req.body), req.user!.id));
});

householdsRouter.delete("/:householdId", canWrite, async (req, res) => {
  const id = parse(idParam, req.params.householdId, "householdId");
  await households.deleteHousehold(id, req.user!.id);
  res.status(204).end();
});

householdsRouter.get("/:householdId/members", canReadMembers, async (req, res) => {
  const id = parse(idParam, req.params.householdId, "householdId");
  res.json(await households.listHouseholdMembers(id));
});

householdsRouter.post("/:householdId/members", canWrite, async (req, res) => {
  const id = parse(idParam, req.params.householdId, "householdId");
  const member = await households.createMember(id, parse(memberCreateBody, req.body), req.user!.id);
  res.status(201).json(member);
});

/* ---------- /api/members ---------- */

export const membersRouter = Router();

membersRouter.get("/:memberId", canReadMembers, async (req, res) => {
  res.json(await households.getMember(parse(idParam, req.params.memberId, "memberId")));
});

membersRouter.patch("/:memberId", canWrite, async (req, res) => {
  const id = parse(idParam, req.params.memberId, "memberId");
  res.json(await households.updateMember(id, parse(memberUpdateBody, req.body), req.user!.id));
});
