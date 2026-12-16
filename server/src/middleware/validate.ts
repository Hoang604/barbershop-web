import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { z } from "zod";
import { ERROR_CODES } from "@barbershop/shared";
import { AppError } from "../errors/app-error.js";

export type ValidationSchemas<B = unknown, Q = unknown, P = unknown> = {
  // Omitted when the route does not validate the request body
  body?: z.ZodType<B>;
  // Omitted when the route does not validate query parameters
  query?: z.ZodType<Q>;
  // Omitted when the route does not validate URL path parameters
  params?: z.ZodType<P>;
};

declare global {
  namespace Express {
    interface Request {
      // Populated by validate({ query }) because req.query is a read-only getter in Express 5
      validatedQuery?: unknown;
      // Populated by validate({ params }) with coerced/parsed route parameters
      validatedParams?: unknown;
    }
  }
}

function formatZodIssues(issues: readonly z.core.$ZodIssue[]) {
  return issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
}

export function validate(schemas: ValidationSchemas): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (schemas.params !== undefined) {
      const parsed = schemas.params.safeParse(req.params);
      if (!parsed.success) {
        next(
          new AppError(
            400,
            ERROR_CODES.VALIDATION_ERROR,
            "Invalid path parameters",
            formatZodIssues(parsed.error.issues),
          ),
        );
        return;
      }
      req.validatedParams = parsed.data;
    }

    if (schemas.query !== undefined) {
      const parsed = schemas.query.safeParse(req.query);
      if (!parsed.success) {
        next(
          new AppError(
            400,
            ERROR_CODES.VALIDATION_ERROR,
            "Invalid query parameters",
            formatZodIssues(parsed.error.issues),
          ),
        );
        return;
      }
      req.validatedQuery = parsed.data;
    }

    if (schemas.body !== undefined) {
      const parsed = schemas.body.safeParse(req.body);
      if (!parsed.success) {
        next(
          new AppError(
            400,
            ERROR_CODES.VALIDATION_ERROR,
            "Invalid request body",
            formatZodIssues(parsed.error.issues),
          ),
        );
        return;
      }
      req.body = parsed.data;
    }

    next();
  };
}
