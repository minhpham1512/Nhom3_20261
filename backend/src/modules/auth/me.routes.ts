import { Router } from "express";
import { AppError } from "../../lib/errors.js";
import { setSessionCookie } from "../../lib/session.js";
import { parse } from "../../middleware/validate.js";
import { changePasswordBody, profileUpdateBody } from "./auth.schema.js";
import * as auth from "./auth.service.js";

export const meRouter = Router();

function requireUserId(id: number | null | undefined): number {
  if (!id) {
    throw new AppError(401, "UNAUTHORIZED", "Không xác định được tài khoản hiện tại.");
  }
  return id;
}

meRouter.get("/", async (req, res) => {
  const userId = requireUserId(req.user?.id);
  res.json(await auth.getMyProfile(userId));
});

meRouter.put("/", async (req, res) => {
  const userId = requireUserId(req.user?.id);
  const body = parse(profileUpdateBody, req.body);
  res.json(await auth.updateMyProfile(userId, body));
});

meRouter.put("/password", async (req, res) => {
  const userId = requireUserId(req.user?.id);
  const body = parse(changePasswordBody, req.body);
  const { newSessionId } = await auth.changeMyPassword(userId, body);
  setSessionCookie(res, newSessionId);
  res.status(204).end();
});
