import { z } from "zod";
import { SLOT_STEP_MINUTES } from "./constants.js";

const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;
const ISO_DATETIME_WITH_OFFSET_REGEX =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;

function isValidCalendarDate(value: string): boolean {
  const match = DATE_REGEX.exec(value);
  if (match === null) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export const positiveIntIdSchema = z.number().int().positive();

export const positiveIntIdParamSchema = z
  .string()
  .regex(/^[1-9]\d*$/, "Must be a positive integer")
  .transform((value) => Number(value));

export const idParamSchema = z.object({
  id: positiveIntIdParamSchema,
});
export type IdParam = z.infer<typeof idParamSchema>;

export const phoneNumberSchema = z
  .string()
  .trim()
  .regex(/^[0-9]{9,15}$/, "Phone number must contain 9 to 15 digits");

export const dateStringSchema = z
  .string()
  .regex(DATE_REGEX, "Date must be in YYYY-MM-DD format")
  .refine(isValidCalendarDate, "Invalid calendar date");

export const timeStringSchema = z
  .string()
  .regex(TIME_REGEX, "Time must be in HH:mm 24-hour format");

export const isoDateTimeSchema = z
  .string()
  .regex(
    ISO_DATETIME_WITH_OFFSET_REGEX,
    "Datetime must be ISO-8601 with timezone offset",
  )
  .refine((value) => !Number.isNaN(Date.parse(value)), "Invalid datetime");

export const durationMinutesSchema = z
  .number()
  .int()
  .positive()
  .refine(
    (value) => value % SLOT_STEP_MINUTES === 0,
    `Duration must be a positive multiple of ${SLOT_STEP_MINUTES} minutes`,
  );

export const nonNegativePriceSchema = z.number().int().nonnegative();
