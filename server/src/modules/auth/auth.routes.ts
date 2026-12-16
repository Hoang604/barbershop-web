import { Router, type Request, type Response } from "express";
import {
  ERROR_CODES,
  USER_ROLES,
  loginBodySchema,
  registerBodySchema,
  type AuthUser,
  type UserRole,
} from "@barbershop/shared";
import { pool } from "../../db/pool.js";
import { AppError } from "../../errors/app-error.js";
import { requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { hashPassword, verifyPassword } from "./password.js";
import {
  clearSessionCookie,
  createSession,
  readSessionTokenFromRequest,
  revokeSession,
  setSessionCookie,
} from "./session.js";

type StoredUserRow = {
  id: number;
  name: string;
  phoneNumber: string;
  passwordHash: string;
  role: UserRole;
  isActive: boolean;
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

function isDuplicateEntryError(error: unknown): boolean {
  if (!isRecord(error)) {
    return false;
  }
  return error["code"] === "ER_DUP_ENTRY" || error["errno"] === 1062;
}

function extractInsertId(result: unknown): number {
  if (!isRecord(result) || typeof result["insertId"] !== "number") {
    throw new Error("MySQL insert did not return a numeric insertId");
  }
  return result["insertId"];
}

function parseStoredUserRow(row: unknown): StoredUserRow {
  if (!isRecord(row)) {
    throw new Error("Invalid user row returned from MySQL");
  }
  const id = Number(row["id"]);
  const name = row["name"];
  const phoneNumber = row["phone_number"];
  const passwordHash = row["password_hash"];
  const role = row["role"];
  const rawActive = row["is_active"];
  const isActive = rawActive === 1 || rawActive === true;

  if (
    !Number.isInteger(id) ||
    id <= 0 ||
    typeof name !== "string" ||
    typeof phoneNumber !== "string" ||
    typeof passwordHash !== "string" ||
    !isUserRole(role) ||
    (rawActive !== 0 && rawActive !== 1 && typeof rawActive !== "boolean")
  ) {
    throw new Error("Malformed user record in database");
  }

  return { id, name, phoneNumber, passwordHash, role, isActive };
}

export const authRouter: Router = Router();

authRouter.post(
  "/register",
  validate({ body: registerBodySchema }),
  async (req: Request, res: Response): Promise<void> => {
    const body = registerBodySchema.parse(req.body);
    const passwordHash = await hashPassword(body.password);

    let insertedUserId: number;
    try {
      const [result] = await pool.execute(
        `INSERT INTO users (name, phone_number, password_hash, role, is_active)
         VALUES (?, ?, ?, 'CUSTOMER', TRUE)`,
        [body.name, body.phoneNumber, passwordHash],
      );
      insertedUserId = extractInsertId(result);
    } catch (error: unknown) {
      if (isDuplicateEntryError(error)) {
        throw new AppError(
          409,
          ERROR_CODES.PHONE_ALREADY_EXISTS,
          "Phone number is already registered",
        );
      }
      throw error;
    }

    const { rawToken } = await createSession(insertedUserId);
    setSessionCookie(res, rawToken);

    const user: AuthUser = {
      id: insertedUserId,
      name: body.name,
      phoneNumber: body.phoneNumber,
      role: "CUSTOMER",
      isActive: true,
    };
    res.status(201).json({ data: { user } });
  },
);

authRouter.post(
  "/login",
  validate({ body: loginBodySchema }),
  async (req: Request, res: Response): Promise<void> => {
    const body = loginBodySchema.parse(req.body);
    const [rows] = await pool.execute(
      `SELECT id, name, phone_number, password_hash, role, is_active
       FROM users
       WHERE phone_number = ?
       LIMIT 1`,
      [body.phoneNumber],
    );

    if (!Array.isArray(rows) || rows.length === 0) {
      throw new AppError(
        401,
        ERROR_CODES.UNAUTHORIZED,
        "Invalid phone number or password",
      );
    }

    const storedUser = parseStoredUserRow(rows[0]);
    const passwordMatches = await verifyPassword(
      body.password,
      storedUser.passwordHash,
    );

    if (!storedUser.isActive || !passwordMatches) {
      throw new AppError(
        401,
        ERROR_CODES.UNAUTHORIZED,
        "Invalid phone number or password",
      );
    }

    const { rawToken } = await createSession(storedUser.id);
    setSessionCookie(res, rawToken);

    const user: AuthUser = {
      id: storedUser.id,
      name: storedUser.name,
      phoneNumber: storedUser.phoneNumber,
      role: storedUser.role,
      isActive: storedUser.isActive,
    };
    res.status(200).json({ data: { user } });
  },
);

authRouter.post(
  "/logout",
  requireAuth,
  async (req: Request, res: Response): Promise<void> => {
    const rawToken = readSessionTokenFromRequest(req);
    if (rawToken !== null) {
      await revokeSession(rawToken);
    }
    clearSessionCookie(res);
    res.status(204).end();
  },
);

authRouter.get(
  "/me",
  requireAuth,
  (req: Request, res: Response): void => {
    if (req.authUser === undefined) {
      throw new AppError(401, ERROR_CODES.UNAUTHORIZED, "Authentication required");
    }
    res.status(200).json({ data: { user: req.authUser } });
  },
);
