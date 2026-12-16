import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  barberUpdateBookingStatusBodySchema,
  canCustomerModifyBooking,
  createTimeOffBodySchema,
  dateStringSchema,
  durationMinutesSchema,
  evaluateBookingStatusTransition,
  getAllowedNextStatuses,
  getDayOfWeek,
  intervalsOverlap,
  isActiveBookingStatus,
  isAlignedToSlotStep,
  isTimeRangeWithinShopHours,
  minutesToTime,
  registerBodySchema,
  timeToMinutes,
} from "@barbershop/shared";

describe("@barbershop/shared schemas and pure rules", () => {
  it("validates calendar dates and rejects impossible dates", () => {
    assert.equal(dateStringSchema.safeParse("2026-12-20").success, true);
    assert.equal(dateStringSchema.safeParse("2024-02-29").success, true);
    assert.equal(dateStringSchema.safeParse("2026-02-30").success, false);
    assert.equal(dateStringSchema.safeParse("20-12-2026").success, false);
  });

  it("enforces positive multiples of 15 minutes for service duration", () => {
    assert.equal(durationMinutesSchema.safeParse(15).success, true);
    assert.equal(durationMinutesSchema.safeParse(45).success, true);
    assert.equal(durationMinutesSchema.safeParse(0).success, false);
    assert.equal(durationMinutesSchema.safeParse(-15).success, false);
    assert.equal(durationMinutesSchema.safeParse(20).success, false);
  });

  it("strips unknown privilege fields such as role during public registration parsing", () => {
    const parsed = registerBodySchema.safeParse({
      name: "Nguyen Van A",
      phoneNumber: "0912345678",
      password: "secret123",
      role: "ADMIN",
    });
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.deepEqual(parsed.data, {
        name: "Nguyen Van A",
        phoneNumber: "0912345678",
        password: "secret123",
      });
      assert.equal("role" in parsed.data, false);
    }
  });

  it("validates discriminated full-day and partial-day time-off payloads", () => {
    assert.equal(
      createTimeOffBodySchema.safeParse({
        isFullDay: true,
        startDate: "2026-12-20",
        endDate: "2026-12-21",
      }).success,
      true,
    );
    assert.equal(
      createTimeOffBodySchema.safeParse({
        isFullDay: true,
        startDate: "2026-12-22",
        endDate: "2026-12-21",
      }).success,
      false,
    );
    assert.equal(
      createTimeOffBodySchema.safeParse({
        isFullDay: false,
        date: "2026-12-20",
        startTime: "09:00",
        endTime: "12:00",
      }).success,
      true,
    );
    assert.equal(
      createTimeOffBodySchema.safeParse({
        isFullDay: false,
        date: "2026-12-20",
        startTime: "12:00",
        endTime: "12:00",
      }).success,
      false,
    );
  });

  it("prevents barbers from submitting CANCELLED status via schema", () => {
    assert.equal(
      barberUpdateBookingStatusBodySchema.safeParse({ status: "IN_PROGRESS" })
        .success,
      true,
    );
    assert.equal(
      barberUpdateBookingStatusBodySchema.safeParse({ status: "CANCELLED" })
        .success,
      false,
    );
  });

  it("evaluates pure time rules consistently (HH:mm, weekday, shop hours, half-open overlap)", () => {
    assert.equal(timeToMinutes("08:30"), 510);
    assert.equal(minutesToTime(510), "08:30");
    assert.equal(isAlignedToSlotStep(510), true);
    assert.equal(isAlignedToSlotStep(515), false);
    assert.equal(getDayOfWeek("2026-12-20"), "SUN");
    assert.equal(getDayOfWeek("2026-12-21"), "MON");

    assert.equal(
      isTimeRangeWithinShopHours("09:00", "17:30", "08:30", "20:30"),
      true,
    );
    assert.equal(
      isTimeRangeWithinShopHours("08:00", "17:30", "08:30", "20:30"),
      false,
    );
    assert.equal(
      isTimeRangeWithinShopHours("09:00", "21:00", "08:30", "20:30"),
      false,
    );

    // Half-open [10:00, 10:30) and [10:30, 11:00) touch without overlapping
    assert.equal(intervalsOverlap(1000, 2000, 2000, 3000), false);
    assert.equal(intervalsOverlap(1000, 2000, 1999, 3000), true);
  });

  it("enforces booking state machine and customer cutoff rules", () => {
    assert.equal(isActiveBookingStatus("CONFIRMED"), true);
    assert.equal(isActiveBookingStatus("IN_PROGRESS"), true);
    assert.equal(isActiveBookingStatus("COMPLETED"), false);
    assert.equal(isActiveBookingStatus("CANCELLED"), false);

    const startTimeMs = Date.parse("2026-12-20T10:00:00+07:00");
    const beforeStartMs = Date.parse("2026-12-20T09:59:00+07:00");
    const atStartMs = startTimeMs;

    assert.deepEqual(
      evaluateBookingStatusTransition({
        actorRole: "BARBER",
        currentStatus: "CONFIRMED",
        targetStatus: "CANCELLED",
        startTimeMs,
        nowMs: atStartMs,
      }),
      { allowed: false, code: "FORBIDDEN_STATUS_TRANSITION" },
    );

    assert.deepEqual(
      evaluateBookingStatusTransition({
        actorRole: "BARBER",
        currentStatus: "CONFIRMED",
        targetStatus: "IN_PROGRESS",
        startTimeMs,
        nowMs: beforeStartMs,
      }),
      { allowed: false, code: "BOOKING_NOT_STARTED" },
    );

    assert.deepEqual(
      getAllowedNextStatuses({
        actorRole: "BARBER",
        currentStatus: "CONFIRMED",
        startTimeMs,
        nowMs: atStartMs,
      }),
      ["IN_PROGRESS", "COMPLETED", "NO_SHOW"],
    );

    assert.deepEqual(
      getAllowedNextStatuses({
        actorRole: "ADMIN",
        currentStatus: "CONFIRMED",
        startTimeMs,
        nowMs: beforeStartMs,
      }),
      ["IN_PROGRESS", "COMPLETED", "NO_SHOW", "CANCELLED"],
    );

    assert.deepEqual(
      getAllowedNextStatuses({
        actorRole: "ADMIN",
        currentStatus: "COMPLETED",
        startTimeMs,
        nowMs: atStartMs,
      }),
      [],
    );

    // Cutoff is 120 minutes before 10:00 -> 08:00 inclusive
    const exactCutoffMs = Date.parse("2026-12-20T08:00:00+07:00");
    const pastCutoffMs = Date.parse("2026-12-20T08:00:01+07:00");
    assert.equal(
      canCustomerModifyBooking({
        status: "CONFIRMED",
        startTimeMs,
        nowMs: exactCutoffMs,
        cancelCutoffMinutes: 120,
      }),
      true,
    );
    assert.equal(
      canCustomerModifyBooking({
        status: "CONFIRMED",
        startTimeMs,
        nowMs: pastCutoffMs,
        cancelCutoffMinutes: 120,
      }),
      false,
    );
    assert.equal(
      canCustomerModifyBooking({
        status: "IN_PROGRESS",
        startTimeMs,
        nowMs: exactCutoffMs,
        cancelCutoffMinutes: 120,
      }),
      false,
    );
  });
});
