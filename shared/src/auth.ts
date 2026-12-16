import { z } from "zod";
import { USER_ROLES } from "./constants.js";
import { phoneNumberSchema, positiveIntIdSchema } from "./primitives.js";

export const userRoleSchema = z.enum(USER_ROLES);

export const passwordSchema = z
  .string()
  .min(6, "Password must be at least 6 characters")
  .max(128, "Password must be at most 128 characters");

// Unknown keys (such as client-supplied `role`) are stripped by Zod so public registration never escalates privileges
export const registerBodySchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  phoneNumber: phoneNumberSchema,
  password: passwordSchema,
});
export type RegisterBody = z.infer<typeof registerBodySchema>;

export const loginBodySchema = z.object({
  phoneNumber: phoneNumberSchema,
  password: z.string().min(1, "Password is required").max(128),
});
export type LoginBody = z.infer<typeof loginBodySchema>;

export const authUserSchema = z.object({
  id: positiveIntIdSchema,
  name: z.string(),
  phoneNumber: z.string(),
  role: userRoleSchema,
  isActive: z.boolean(),
});
export type AuthUser = z.infer<typeof authUserSchema>;

export const authResponseDataSchema = z.object({
  user: authUserSchema,
});
export type AuthResponseData = z.infer<typeof authResponseDataSchema>;
