import { Router } from "express";
import {
  clearSessionCookie,
  getSessionIdFromRequest,
  setSessionCookie,
} from "../../lib/session.js";
import { authenticate } from "../../middleware/auth.js";
import { parse } from "../../middleware/validate.js";
import { loginBody } from "./auth.schema.js";
import * as auth from "./auth.service.js";

export const authRouter = Router();

authRouter.post("/login", async (req, res) => {
  const body = parse(loginBody, req.body);
  const { sessionId, response } = await auth.login(body, getSessionIdFromRequest(req));
  setSessionCookie(res, sessionId);
  res.json(response);
});

authRouter.post("/logout", authenticate, async (req, res) => {
  await auth.logout(req.user?.sessionId);
  clearSessionCookie(res);
  res.status(204).end();
});
