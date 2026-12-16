import { z } from "zod";
import { ERROR_CODES, type ErrorCode } from "./constants.js";

export const errorCodeSchema = z.enum(ERROR_CODES);

export const validationIssueSchema = z.object({
  path: z.string(),
  message: z.string(),
});
export type ValidationIssue = z.infer<typeof validationIssueSchema>;

export type ApiErrorBody = {
  code: ErrorCode;
  message: string;
  // Present when a validation or conflict response includes structured item details
  details?: unknown[];
};

export type ApiErrorResponse = {
  error: ApiErrorBody;
};

export type ApiSuccessResponse<T> = {
  data: T;
};

export const apiErrorResponseSchema = z.object({
  error: z.object({
    code: errorCodeSchema,
    message: z.string(),
    details: z.array(z.unknown()).optional(),
  }),
});

export function createApiSuccessResponseSchema<T extends z.ZodType>(
  dataSchema: T,
) {
  return z.object({
    data: dataSchema,
  });
}
