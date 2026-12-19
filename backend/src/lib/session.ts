import crypto from "node:crypto";
import type { Request, Response } from "express";
import { prisma } from "./db.js";

export const SESSION_COOKIE_NAME = "bluemoon.sid";
export const IDLE_TIMEOUT_SECONDS = 30 * 60; // 30 phút theo doc/swagger.yaml
const IDLE_TIMEOUT_MS = IDLE_TIMEOUT_SECONDS * 1000;

export function generateSessionId(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function getSessionIdFromRequest(req: Request): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const name = part.slice(0, idx).trim();
    if (name === SESSION_COOKIE_NAME) {
      const value = part.slice(idx + 1).trim();
      return value ? decodeURIComponent(value) : null;
    }
  }
  return null;
}

export function setSessionCookie(res: Response, sessionId: string): void {
  res.cookie(SESSION_COOKIE_NAME, sessionId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: IDLE_TIMEOUT_MS,
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}

export async function createSession(taiKhoanId: number): Promise<string> {
  const id = generateSessionId();
  const hetHanLuc = new Date(Date.now() + IDLE_TIMEOUT_MS);
  await prisma.phienDangNhap.create({
    data: { id, taiKhoanId, hetHanLuc },
  });
  return id;
}

export async function refreshSession(sessionId: string): Promise<void> {
  const hetHanLuc = new Date(Date.now() + IDLE_TIMEOUT_MS);
  await prisma.phienDangNhap.update({
    where: { id: sessionId },
    data: { hetHanLuc },
  });
}

export async function deleteSession(sessionId: string): Promise<void> {
  await prisma.phienDangNhap.deleteMany({ where: { id: sessionId } });
}

export async function deleteAllUserSessions(taiKhoanId: number): Promise<void> {
  await prisma.phienDangNhap.deleteMany({ where: { taiKhoanId } });
}

export async function replaceUserSessionsWithNew(taiKhoanId: number): Promise<string> {
  const newId = generateSessionId();
  const hetHanLuc = new Date(Date.now() + IDLE_TIMEOUT_MS);
  await prisma.$transaction([
    prisma.phienDangNhap.deleteMany({ where: { taiKhoanId } }),
    prisma.phienDangNhap.create({ data: { id: newId, taiKhoanId, hetHanLuc } }),
  ]);
  return newId;
}
