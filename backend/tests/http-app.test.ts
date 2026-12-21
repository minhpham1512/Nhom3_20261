import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { app } from "../src/app.js";
import { prisma } from "../src/lib/db.js";

describe("HTTP layer - Express app middleware & guards", () => {
  let server: http.Server;
  let baseUrl: string;
  let savedAllowDevAuth: string | undefined;

  before(async () => {
    savedAllowDevAuth = process.env.ALLOW_DEV_AUTH;
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    if (savedAllowDevAuth === undefined) delete process.env.ALLOW_DEV_AUTH;
    else process.env.ALLOW_DEV_AUTH = savedAllowDevAuth;
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
    await prisma.$disconnect().catch(() => {});
  });

  it("GET /health trả 200 { status: 'ok' }", async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: "ok" });
  });

  it("CORS cho phép origin hợp lệ, xử lý OPTIONS 204 và chặn origin lạ", async () => {
    const allowedOrigin = process.env.FRONTEND_ORIGIN ?? "http://localhost:5173";

    const preflight = await fetch(`${baseUrl}/health`, {
      method: "OPTIONS",
      headers: { Origin: allowedOrigin },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("access-control-allow-origin"), allowedOrigin);
    assert.equal(preflight.headers.get("access-control-allow-credentials"), "true");

    const disallowed = await fetch(`${baseUrl}/health`, {
      headers: { Origin: "https://evil.example.com" },
    });
    assert.equal(disallowed.status, 200);
    assert.equal(disallowed.headers.get("access-control-allow-origin"), null);
  });

  it("đường dẫn không tồn tại trả 404 RESOURCE_NOT_FOUND", async () => {
    const res = await fetch(`${baseUrl}/unknown-route`);
    assert.equal(res.status, 404);
    const body = (await res.json()) as { code: string };
    assert.equal(body.code, "RESOURCE_NOT_FOUND");
  });

  it("route bảo vệ /api/fees không có cookie trả 401 UNAUTHORIZED", async () => {
    const res = await fetch(`${baseUrl}/api/fees`);
    assert.equal(res.status, 401);
    const body = (await res.json()) as { code: string };
    assert.equal(body.code, "UNAUTHORIZED");
  });

  it("JSON body hỏng gửi vào POST /api/auth/login trả 400 VALIDATION_ERROR", async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad json",
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { code: string; fields: unknown[] };
    assert.equal(body.code, "VALIDATION_ERROR");
    assert.ok(Array.isArray(body.fields));
  });

  it("ALLOW_DEV_AUTH=true với X-Dev-Role CU_DAN gọi /api/users trả 403 FORBIDDEN", async () => {
    process.env.ALLOW_DEV_AUTH = "true";
    try {
      const res = await fetch(`${baseUrl}/api/users`, {
        headers: { "X-Dev-Role": "CU_DAN" },
      });
      assert.equal(res.status, 403);
      const body = (await res.json()) as { code: string };
      assert.equal(body.code, "FORBIDDEN");
    } finally {
      if (savedAllowDevAuth === undefined) delete process.env.ALLOW_DEV_AUTH;
      else process.env.ALLOW_DEV_AUTH = savedAllowDevAuth;
    }
  });
});
