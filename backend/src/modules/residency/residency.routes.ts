import { Router } from "express";
import { requireRoles } from "../../middleware/auth.js";
import { parse } from "../../middleware/validate.js";
import { idParam } from "../../lib/schemas.js";
import { listResidenceRecordsQuery, memberEventCreateBody, residenceRecordCreateBody } from "./residency.schema.js";
import * as residency from "./residency.service.js";

// Quyền theo x-roles trong doc/swagger.yaml (US10, US11).
const canRead = requireRoles("ADMIN", "CAN_BO_CU_DAN", "TRUONG_BQT");
const canWrite = requireRoles("CAN_BO_CU_DAN", "ADMIN");

/* ---------- /api/members/:memberId/events ---------- */

export const memberEventsRouter = Router();

memberEventsRouter.get("/:memberId/events", canRead, async (req, res) => {
  res.json(await residency.listMemberEvents(parse(idParam, req.params.memberId, "memberId")));
});

memberEventsRouter.post("/:memberId/events", canWrite, async (req, res) => {
  const id = parse(idParam, req.params.memberId, "memberId");
  const event = await residency.createMemberEvent(id, parse(memberEventCreateBody, req.body), req.user!.id);
  res.status(201).json(event);
});

/* ---------- /api/residence-records ---------- */

export const residenceRecordsRouter = Router();

residenceRecordsRouter.get("/", canRead, async (req, res) => {
  res.json(await residency.listResidenceRecords(parse(listResidenceRecordsQuery, req.query)));
});

residenceRecordsRouter.post("/", canWrite, async (req, res) => {
  const record = await residency.createResidenceRecord(parse(residenceRecordCreateBody, req.body), req.user!.id);
  res.status(201).json(record);
});
