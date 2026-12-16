import { createHash, randomBytes } from "node:crypto";
import type { Request, Response } from "express";
import { USER_ROLES, type UserRole } from "@barbershop/shared";
import { config } from "../../config.js";
import { pool } from "../../db/pool.js";

export const SESSION_COOKIE_NAME = "barbershop_session";
const SESSION_TOKEN_BYTES = 32;

export type AuthenticatedUser = {
  id: number;
  name: string;
  phoneNumber: string;
  role: UserRole;
  isActive: true;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isUserRole(value: unknown): value is UserRole {
  return (
    typeof value === "string" &&
    USER_ROLES.some((allowedRole) => allowedRole === value)
  );
}

function hashSessionToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

function parseSessionUserRow(row: unknown): AuthenticatedUser | null {
  if (!isRecord(row)) {
    return null;
  }
  const id = Number(row["id"]);
  const name = row["name"];
  const phoneNumber = row["phone_number"];
  const role = row["role"];
  const rawActive = row["is_active"];
  const isActive = rawActive === 1 || rawActive === true;

  if (
    !Number.isInteger(id) ||
    id <= 0 ||
    typeof name !== "string" ||
    typeof phoneNumber !== "string" ||
    !isUserRole(role) ||
    !isActive
  ) {
    return null;
  }

  return {
    id,
    name,
    phoneNumber,
    role,
    isActive: true,
  };
}

export async function createSession(
  userId: number,
): Promise<{ rawToken: string; expiresAt: Date }> {
  const rawToken = randomBytes(SESSION_TOKEN_BYTES).toString("hex");
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + config.sessionTtlHours * 3600 * 1000);

  await pool.execute(
    `INSERT INTO sessions (token_hash, user_id, expires_at)
     VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? HOUR))`,
    [tokenHash, userId, config.sessionTtlHours],
  );

  return { rawToken, expiresAt };
}

export async function findActiveSessionUser(
  rawToken: string,
): Promise<AuthenticatedUser | null> {
  const tokenHash = hashSessionToken(rawToken);
  const [rows] = await pool.execute(
    `SELECT u.id, u.name, u.phone_number, u.role, u.is_active
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?
       AND s.revoked_at IS NULL
       AND s.expires_at > NOW()
       AND u.is_active = TRUE
     LIMIT 1`,
    [tokenHash],
  );

  if (!Array.isArray(rows) || rows.length === 0) {
    return null;
  }
  return parseSessionUserRow(rows[0]);
}

export async function revokeSession(rawToken: string): Promise<void> {
  const tokenHash = hashSessionToken(rawToken);
  await pool.execute(
    `UPDATE sessions
     SET revoked_at = NOW()
     WHERE token_hash = ? AND revoked_at IS NULL`,
    [tokenHash],
  );
}

export function readSessionTokenFromRequest(req: Request): string | null {
  const cookieHeader = req.headers.cookie;
  if (cookieHeader === undefined || cookieHeader.trim() === "") {
    return null;
  }

  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex <= 0) {
      continue;
    }
    const name = trimmed.slice(0, separatorIndex).trim();
    if (name !== SESSION_COOKIE_NAME) {
      continue;
    }
    const value = trimmed.slice(separatorIndex + 1).trim();
    if (value.length === 0) {
      return null;
    }
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }
  return null;
}

function buildCookieDirectives(maxAgeSeconds: number): string {
  const parts = [
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (config.isProduction) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function setSessionCookie(res: Response, rawToken: string): void {
  const maxAgeSeconds = config.sessionTtlHours * 3600;
  res.append(
    "Set-Cookie",
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}; ${buildCookieDirectives(maxAgeSeconds)}`,
  );
}

export function clearSessionCookie(res: Response): void {
  res.append(
    "Set-Cookie",
    `${SESSION_COOKIE_NAME}=; ${buildCookieDirectives(0)}`,
  );
}
