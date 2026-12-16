import { z } from "zod";
import { DAYS_OF_WEEK } from "./constants.js";
import {
  dateStringSchema,
  isoDateTimeSchema,
  positiveIntIdSchema,
  timeStringSchema,
} from "./primitives.js";
import { dayOfWeekSchema } from "./shop.js";
import { timeToMinutes } from "./time-rules.js";

export const weeklyScheduleDaySchema = z
  .object({
    dayOfWeek: dayOfWeekSchema,
    isWorking: z.boolean(),
    startTime: timeStringSchema.nullable().optional(),
    endTime: timeStringSchema.nullable().optional(),
  })
  .superRefine((day, ctx) => {
    if (!day.isWorking) {
      if (day.startTime !== undefined && day.startTime !== null) {
        ctx.addIssue({
          code: "custom",
          path: ["startTime"],
          message: "startTime must be null or omitted when isWorking is false",
        });
      }
      if (day.endTime !== undefined && day.endTime !== null) {
        ctx.addIssue({
          code: "custom",
          path: ["endTime"],
          message: "endTime must be null or omitted when isWorking is false",
        });
      }
      return;
    }

    if (day.startTime === undefined || day.startTime === null) {
      ctx.addIssue({
        code: "custom",
        path: ["startTime"],
        message: "startTime is required when isWorking is true",
      });
    }
    if (day.endTime === undefined || day.endTime === null) {
      ctx.addIssue({
        code: "custom",
        path: ["endTime"],
        message: "endTime is required when isWorking is true",
      });
    }
    if (
      day.startTime !== undefined &&
      day.startTime !== null &&
      day.endTime !== undefined &&
      day.endTime !== null &&
      timeToMinutes(day.endTime) <= timeToMinutes(day.startTime)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["endTime"],
        message: "endTime must be after startTime",
      });
    }
  });
export type WeeklyScheduleDay = z.infer<typeof weeklyScheduleDaySchema>;

export const putWeeklyScheduleBodySchema = z.object({
  days: z
    .array(weeklyScheduleDaySchema)
    .length(DAYS_OF_WEEK.length, "Must provide all 7 days of the week")
    .refine(
      (days) => new Set(days.map((d) => d.dayOfWeek)).size === DAYS_OF_WEEK.length,
      "Each day of the week must appear exactly once",
    ),
});
export type PutWeeklyScheduleBody = z.infer<typeof putWeeklyScheduleBodySchema>;

const fullDayTimeOffBodySchema = z
  .object({
    isFullDay: z.literal(true),
    startDate: dateStringSchema,
    endDate: dateStringSchema,
    reason: z.string().trim().max(255).nullable().optional(),
  })
  .refine((data) => data.endDate >= data.startDate, {
    path: ["endDate"],
    message: "endDate must be on or after startDate",
  });

const partialDayTimeOffBodySchema = z
  .object({
    isFullDay: z.literal(false),
    date: dateStringSchema,
    startTime: timeStringSchema,
    endTime: timeStringSchema,
    reason: z.string().trim().max(255).nullable().optional(),
  })
  .refine((data) => timeToMinutes(data.endTime) > timeToMinutes(data.startTime), {
    path: ["endTime"],
    message: "endTime must be after startTime",
  });

export const createTimeOffBodySchema = z.discriminatedUnion("isFullDay", [
  fullDayTimeOffBodySchema,
  partialDayTimeOffBodySchema,
]);
export type CreateTimeOffBody = z.infer<typeof createTimeOffBodySchema>;

export const timeOffSchema = z.object({
  id: positiveIntIdSchema,
  barberId: positiveIntIdSchema,
  isFullDay: z.boolean(),
  startTime: isoDateTimeSchema,
  endTime: isoDateTimeSchema,
  reason: z.string().nullable(),
});
export type TimeOff = z.infer<typeof timeOffSchema>;

export const listTimeOffsQuerySchema = z.object({
  from: dateStringSchema.optional(),
  to: dateStringSchema.optional(),
});
export type ListTimeOffsQuery = z.infer<typeof listTimeOffsQuerySchema>;
