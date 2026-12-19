import { Router } from "express";
import { requireRoles } from "../../middleware/auth.js";
import { parse } from "../../middleware/validate.js";
import { idParam } from "../../lib/schemas.js";
import { listVehiclesQuery, vehicleCancelBody, vehicleCreateBody } from "./vehicles.schema.js";
import * as vehicles from "./vehicles.service.js";

// Quyền theo x-roles trong doc/swagger.yaml (US28).
const canRead = requireRoles("ADMIN", "KE_TOAN", "CAN_BO_CU_DAN", "TRUONG_BQT");
const canWrite = requireRoles("CAN_BO_CU_DAN", "ADMIN");

export const vehiclesRouter = Router();

vehiclesRouter.get("/", canRead, async (req, res) => {
  res.json(await vehicles.listVehicles(parse(listVehiclesQuery, req.query)));
});

vehiclesRouter.post("/", canWrite, async (req, res) => {
  const created = await vehicles.registerVehicle(parse(vehicleCreateBody, req.body), req.user!.id);
  res.status(201).json(created);
});

vehiclesRouter.post("/:vehicleId/cancel", canWrite, async (req, res) => {
  const id = parse(idParam, req.params.vehicleId, "vehicleId");
  res.json(await vehicles.cancelVehicle(id, parse(vehicleCancelBody, req.body ?? {}), req.user!.id));
});
