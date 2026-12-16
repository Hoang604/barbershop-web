import { z } from "zod";
import { passwordSchema } from "./auth.js";
import {
  durationMinutesSchema,
  nonNegativePriceSchema,
  phoneNumberSchema,
  positiveIntIdSchema,
} from "./primitives.js";

export const serviceSchema = z.object({
  id: positiveIntIdSchema,
  name: z.string(),
  description: z.string().nullable(),
  price: nonNegativePriceSchema,
  durationMinutes: durationMinutesSchema,
  isActive: z.boolean(),
});
export type Service = z.infer<typeof serviceSchema>;

export const createServiceBodySchema = z.object({
  name: z.string().trim().min(1, "Service name is required").max(100),
  description: z.string().trim().max(255).nullable().optional(),
  price: nonNegativePriceSchema,
  durationMinutes: durationMinutesSchema,
  isActive: z.boolean().optional(),
});
export type CreateServiceBody = z.infer<typeof createServiceBodySchema>;

export const updateServiceBodySchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    description: z.string().trim().max(255).nullable().optional(),
    price: nonNegativePriceSchema.optional(),
    durationMinutes: durationMinutesSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (data) => Object.values(data).some((value) => value !== undefined),
    "At least one field must be provided",
  );
export type UpdateServiceBody = z.infer<typeof updateServiceBodySchema>;

export const publicBarberSchema = z.object({
  id: positiveIntIdSchema,
  name: z.string(),
});
export type PublicBarber = z.infer<typeof publicBarberSchema>;

export const adminBarberSchema = z.object({
  id: positiveIntIdSchema,
  name: z.string(),
  phoneNumber: z.string(),
  isActive: z.boolean(),
});
export type AdminBarber = z.infer<typeof adminBarberSchema>;

export const createBarberBodySchema = z.object({
  name: z.string().trim().min(1, "Barber name is required").max(100),
  phoneNumber: phoneNumberSchema,
  password: passwordSchema,
});
export type CreateBarberBody = z.infer<typeof createBarberBodySchema>;

export const updateBarberBodySchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (data) => Object.values(data).some((value) => value !== undefined),
    "At least one field must be provided",
  );
export type UpdateBarberBody = z.infer<typeof updateBarberBodySchema>;
