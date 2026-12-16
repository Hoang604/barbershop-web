import type { NextFunction, Request, RequestHandler, Response } from "express";
import { ERROR_CODES, type UserRole } from "@barbershop/shared";
import { AppError } from "../errors/app-error.js";
import {
  findActiveSessionUser,
  readSessionTokenFromRequest,
  type AuthenticatedUser,
} from "../modules/auth/session.js";

export type { AuthenticatedUser };

declare global {
  namespace Express {
    interface Request {
      // Undefined when the request is unauthenticated (Guest)
      authUser?: AuthenticatedUser;
    }
  }
}

export const optionalAuth: RequestHandler = async (
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  const rawToken = readSessionTokenFromRequest(req);
  if (rawToken !== null) {
    const user = await findActiveSessionUser(rawToken);
    if (user !== null) {
      req.authUser = user;
    }
  }
  next();
};

export const requireAuth: RequestHandler = async (
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  const rawToken = readSessionTokenFromRequest(req);
  if (rawToken === null) {
    next(new AppError(401, ERROR_CODES.UNAUTHORIZED, "Authentication required"));
    return;
  }

  const user = await findActiveSessionUser(rawToken);
  if (user === null) {
    next(
      new AppError(
        401,
        ERROR_CODES.UNAUTHORIZED,
        "Session is invalid, expired, or account is inactive",
      ),
    );
    return;
  }

  req.authUser = user;
  next();
};

export function requireRole(...roles: UserRole[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (req.authUser === undefined) {
      next(
        new AppError(401, ERROR_CODES.UNAUTHORIZED, "Authentication required"),
      );
      return;
    }
    if (!roles.includes(req.authUser.role)) {
      next(
        new AppError(
          403,
          ERROR_CODES.FORBIDDEN,
          "Insufficient permissions for this action",
        ),
      );
      return;
    }
    next();
  };
}
