import { z } from "zod";
import { DAYS_OF_WEEK } from "./constants.js";
import { dateStringSchema, timeStringSchema } from "./primitives.js";
import { timeToMinutes } from "./time-rules.js";

export const dayOfWeekSchema = z.enum(DAYS_OF_WEEK);

export const shopConfigSchema = z.object({
  openTime: timeStringSchema,
  closeTime: timeStringSchema,
  workDays: z.array(dayOfWeekSchema).min(1),
  cancelCutoffMinutes: z.number().int().nonnegative(),
  minAdvanceBookingMinutes: z.number().int().nonnegative(),
  maxAdvanceBookingDays: z.number().int().positive(),
});
export type ShopConfig = z.infer<typeof shopConfigSchema>;

export const updateShopConfigBodySchema = shopConfigSchema
  .refine(
    (data) => new Set(data.workDays).size === data.workDays.length,
    { path: ["workDays"], message: "workDays must not contain duplicates" },
  )
  .refine(
    (data) => timeToMinutes(data.closeTime) > timeToMinutes(data.openTime),
    { path: ["closeTime"], message: "closeTime must be after openTime" },
  );
export type UpdateShopConfigBody = z.infer<typeof updateShopConfigBodySchema>;

export const shopHolidaySchema = z.object({
  closedDate: dateStringSchema,
  reason: z.string().trim().min(1).max(255),
});
export type ShopHoliday = z.infer<typeof shopHolidaySchema>;

export const createHolidayBodySchema = shopHolidaySchema;
export type CreateHolidayBody = z.infer<typeof createHolidayBodySchema>;

export const holidayDateParamSchema = z.object({
  closedDate: dateStringSchema,
});
export type HolidayDateParam = z.infer<typeof holidayDateParamSchema>;

export const listHolidaysQuerySchema = z.object({
  // Omitted when caller requests holidays without a lower date bound
  from: dateStringSchema.optional(),
  // Omitted when caller requests holidays without an upper date bound
  to: dateStringSchema.optional(),
});
export type ListHolidaysQuery = z.infer<typeof listHolidaysQuerySchema>;

export const publicShopInfoSchema = shopConfigSchema.extend({
  upcomingHolidays: z.array(shopHolidaySchema),
});
export type PublicShopInfo = z.infer<typeof publicShopInfoSchema>;
