import { Router } from "express";
import { idParam } from "../../lib/schemas.js";
import { requireRoles } from "../../middleware/auth.js";
import { parse } from "../../middleware/validate.js";
import {
  listUsersQuery,
  updateUserRoleBody,
  updateUserStatusBody,
  userCreateBody,
} from "./users.schema.js";
import * as users from "./users.service.js";

export const usersRouter = Router();

const adminOnly = requireRoles("ADMIN");

usersRouter.get("/", adminOnly, async (req, res) => {
  res.json(await users.listUsers(parse(listUsersQuery, req.query)));
});

usersRouter.post("/", adminOnly, async (req, res) => {
  const created = await users.createUser(parse(userCreateBody, req.body), req.user!.id);
  res.status(201).json(created);
});

usersRouter.get("/:userId", adminOnly, async (req, res) => {
  const id = parse(idParam, req.params.userId, "userId");
  res.json(await users.getUser(id));
});

usersRouter.patch("/:userId/role", adminOnly, async (req, res) => {
  const id = parse(idParam, req.params.userId, "userId");
  const { role } = parse(updateUserRoleBody, req.body);
  res.json(await users.updateUserRole(id, role, req.user!.id));
});

usersRouter.patch("/:userId/status", adminOnly, async (req, res) => {
  const id = parse(idParam, req.params.userId, "userId");
  const { status } = parse(updateUserStatusBody, req.body);
  res.json(await users.updateUserStatus(id, status, req.user!.id));
});

usersRouter.post("/:userId/password-reset", adminOnly, async (req, res) => {
  const id = parse(idParam, req.params.userId, "userId");
  res.json(await users.resetUserPassword(id, req.user!.id));
});
