import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import {
  ERROR_CODES,
  type ApiErrorResponse,
  type ErrorCode,
} from "@barbershop/shared";

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: ErrorCode;
  // Present when a validation or conflict error returns structured item details
  readonly details?: unknown[];

  constructor(
    statusCode: number,
    code: ErrorCode,
    message: string,
    details?: unknown[],
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    if (details !== undefined) {
      this.details = details;
    }
  }
}

function isBodyParseError(error: unknown): boolean {
  if (!(error instanceof SyntaxError)) {
    return false;
  }
  return "status" in error && error.status === 400;
}

export function notFoundHandler(
  _req: Request,
  _res: Response,
  next: NextFunction,
): void {
  next(new AppError(404, ERROR_CODES.NOT_FOUND, "Resource not found"));
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    const payload: ApiErrorResponse = {
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    };
    res.status(err.statusCode).json(payload);
    return;
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));
    const payload: ApiErrorResponse = {
      error: {
        code: ERROR_CODES.VALIDATION_ERROR,
        message: "Request validation failed",
        details,
      },
    };
    res.status(400).json(payload);
    return;
  }

  if (isBodyParseError(err)) {
    const payload: ApiErrorResponse = {
      error: {
        code: ERROR_CODES.VALIDATION_ERROR,
        message: "Malformed JSON request body",
      },
    };
    res.status(400).json(payload);
    return;
  }

  console.error("Unhandled server error:", err);
  const payload: ApiErrorResponse = {
    error: {
      code: ERROR_CODES.INTERNAL_ERROR,
      message: "Internal server error",
    },
  };
  res.status(500).json(payload);
}
