import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { Router } from "express";
import { z } from "zod";
import { closePool, pool } from "../src/db/pool.js";
import { seedDatabase } from "../src/db/seed.js";
import { requireAuth, requireRole } from "../src/middleware/auth.js";
import { validate } from "../src/middleware/validate.js";
import {
  extractCookiePair,
  resetDatabase,
  startTestServer,
  type TestServerHandle,
} from "./helpers/test-env.js";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

describe("HTTP Core, Auth lifecycle, RBAC, and validation boundary", () => {
  let server: TestServerHandle;

  before(async () => {
    server = await startTestServer({
      mountExtraRoutes(apiV1) {
        const testRouter = Router();
        testRouter.get(
          "/admin-only",
          requireAuth,
          requireRole("ADMIN"),
          (_req, res) => {
            res.status(200).json({ data: { ok: true } });
          },
        );
        testRouter.get(
          "/query-check",
          validate({
            query: z.object({
              count: z.string().regex(/^[1-9]\d*$/).transform(Number),
            }),
          }),
          (req, res) => {
            res.status(200).json({ data: req.validatedQuery });
          },
        );
        apiV1.use("/_test", testRouter);
      },
    });
  });

  beforeEach(async () => {
    await resetDatabase();
  });

  after(async () => {
    await server.close();
    await closePool();
  });

  it("returns 200 ok from GET /api/v1/health", async () => {
    const res = await server.request("/api/v1/health");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { data: { status: "ok" } });
  });

  it("TC-14: registers CUSTOMER, strips client-supplied ADMIN role, hashes password, and sets HttpOnly cookie", async () => {
    const res = await server.request("/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Khach Hang A",
        phoneNumber: "0912345678",
        password: "secret123",
        role: "ADMIN",
      }),
    });

    assert.equal(res.status, 201);
    assert.equal(res.setCookies.length, 1);
    assert.match(res.setCookies[0] ?? "", /barbershop_session=/);
    assert.match(res.setCookies[0] ?? "", /HttpOnly/);
    assert.match(res.setCookies[0] ?? "", /SameSite=Lax/);

    assert.ok(isRecord(res.body) && isRecord(res.body["data"]));
    const user = res.body["data"]["user"];
    assert.ok(isRecord(user));
    assert.equal(user["role"], "CUSTOMER");
    assert.equal(user["phoneNumber"], "0912345678");
    assert.equal("passwordHash" in user, false);
    assert.equal("password_hash" in user, false);

    const [dbRows] = await pool.execute(
      "SELECT role, password_hash FROM users WHERE phone_number = ?",
      ["0912345678"],
    );
    assert.ok(Array.isArray(dbRows) && dbRows.length === 1);
    const stored = dbRows[0];
    assert.ok(isRecord(stored));
    assert.equal(stored["role"], "CUSTOMER");
    assert.match(String(stored["password_hash"]), /^scrypt\$[0-9a-f]+\$[0-9a-f]+$/);
    assert.notEqual(stored["password_hash"], "secret123");
  });

  it("rejects duplicate phone registration with 409 PHONE_ALREADY_EXISTS", async () => {
    const payload = JSON.stringify({
      name: "Khach A",
      phoneNumber: "0912345678",
      password: "secret123",
    });

    const first = await server.request("/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
    });
    assert.equal(first.status, 201);

    const duplicate = await server.request("/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
    });
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.setCookies.length, 0);
    assert.ok(isRecord(duplicate.body) && isRecord(duplicate.body["error"]));
    assert.equal(duplicate.body["error"]["code"], "PHONE_ALREADY_EXISTS");
  });

  it("supports login, /auth/me, and authoritative server-side session revocation on logout", async () => {
    await seedDatabase();

    const loginRes = await server.request("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phoneNumber: "0900000001",
        password: "admin123",
      }),
    });
    assert.equal(loginRes.status, 200);
    const cookie = extractCookiePair(loginRes.setCookies);

    const meRes = await server.request("/api/v1/auth/me", { cookie });
    assert.equal(meRes.status, 200);
    assert.ok(isRecord(meRes.body) && isRecord(meRes.body["data"]));
    const meUser = meRes.body["data"]["user"];
    assert.ok(isRecord(meUser));
    assert.equal(meUser["role"], "ADMIN");
    assert.equal(meUser["phoneNumber"], "0900000001");

    const logoutRes = await server.request("/api/v1/auth/logout", {
      method: "POST",
      cookie,
    });
    assert.equal(logoutRes.status, 204);
    assert.match(logoutRes.setCookies[0] ?? "", /Max-Age=0/);

    // Replaying the revoked cookie must fail server-side
    const replayRes = await server.request("/api/v1/auth/me", { cookie });
    assert.equal(replayRes.status, 401);
    assert.ok(isRecord(replayRes.body) && isRecord(replayRes.body["error"]));
    assert.equal(replayRes.body["error"]["code"], "UNAUTHORIZED");
  });

  it("rejects wrong password, unknown phone, and deactivated accounts with 401 UNAUTHORIZED", async () => {
    await seedDatabase();

    const wrongPass = await server.request("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phoneNumber: "0900000002",
        password: "wrong-password",
      }),
    });
    assert.equal(wrongPass.status, 401);

    const unknownPhone = await server.request("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phoneNumber: "0999999999",
        password: "barber123",
      }),
    });
    assert.equal(unknownPhone.status, 401);

    // Login first, then deactivate account and confirm existing session is rejected immediately
    const activeLogin = await server.request("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phoneNumber: "0900000002",
        password: "barber123",
      }),
    });
    assert.equal(activeLogin.status, 200);
    const barberCookie = extractCookiePair(activeLogin.setCookies);

    await pool.execute(
      "UPDATE users SET is_active = FALSE WHERE phone_number = ?",
      ["0900000002"],
    );

    const deactivatedMe = await server.request("/api/v1/auth/me", {
      cookie: barberCookie,
    });
    assert.equal(deactivatedMe.status, 401);

    const deactivatedLogin = await server.request("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phoneNumber: "0900000002",
        password: "barber123",
      }),
    });
    assert.equal(deactivatedLogin.status, 401);
  });

  it("TC-28: enforces RBAC (403 FORBIDDEN) and Zod validation (400 VALIDATION_ERROR)", async () => {
    await seedDatabase();

    const barberLogin = await server.request("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phoneNumber: "0900000002",
        password: "barber123",
      }),
    });
    const barberCookie = extractCookiePair(barberLogin.setCookies);

    const forbiddenRes = await server.request("/api/v1/_test/admin-only", {
      cookie: barberCookie,
    });
    assert.equal(forbiddenRes.status, 403);
    assert.ok(isRecord(forbiddenRes.body) && isRecord(forbiddenRes.body["error"]));
    assert.equal(forbiddenRes.body["error"]["code"], "FORBIDDEN");

    const adminLogin = await server.request("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phoneNumber: "0900000001",
        password: "admin123",
      }),
    });
    const adminCookie = extractCookiePair(adminLogin.setCookies);

    const allowedRes = await server.request("/api/v1/_test/admin-only", {
      cookie: adminCookie,
    });
    assert.equal(allowedRes.status, 200);
    assert.deepEqual(allowedRes.body, { data: { ok: true } });

    const invalidBody = await server.request("/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "",
        phoneNumber: "abc",
        password: "123",
      }),
    });
    assert.equal(invalidBody.status, 400);
    assert.ok(isRecord(invalidBody.body) && isRecord(invalidBody.body["error"]));
    assert.equal(invalidBody.body["error"]["code"], "VALIDATION_ERROR");
    assert.ok(Array.isArray(invalidBody.body["error"]["details"]));

    const validQuery = await server.request("/api/v1/_test/query-check?count=3");
    assert.equal(validQuery.status, 200);
    assert.deepEqual(validQuery.body, { data: { count: 3 } });

    const invalidQuery = await server.request(
      "/api/v1/_test/query-check?count=0",
    );
    assert.equal(invalidQuery.status, 400);

    const notFound = await server.request("/api/v1/does-not-exist");
    assert.equal(notFound.status, 404);
    assert.ok(isRecord(notFound.body) && isRecord(notFound.body["error"]));
    assert.equal(notFound.body["error"]["code"], "NOT_FOUND");
  });
});
