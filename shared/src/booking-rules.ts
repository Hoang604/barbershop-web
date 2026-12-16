import {
  ACTIVE_BOOKING_STATUSES,
  BOOKING_STATUSES,
  type ActiveBookingStatus,
  type BookingStatus,
} from "./constants.js";

const BARBER_TRANSITIONS: Readonly<
  Record<BookingStatus, readonly BookingStatus[]>
> = {
  CONFIRMED: ["IN_PROGRESS", "COMPLETED", "NO_SHOW"],
  IN_PROGRESS: ["COMPLETED"],
  COMPLETED: [],
  NO_SHOW: [],
  CANCELLED: [],
};

const ADMIN_TRANSITIONS: Readonly<
  Record<BookingStatus, readonly BookingStatus[]>
> = {
  CONFIRMED: ["IN_PROGRESS", "COMPLETED", "NO_SHOW", "CANCELLED"],
  IN_PROGRESS: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  NO_SHOW: [],
  CANCELLED: [],
};

export function isActiveBookingStatus(
  status: BookingStatus,
): status is ActiveBookingStatus {
  return ACTIVE_BOOKING_STATUSES.some((activeStatus) => activeStatus === status);
}

export type TransitionEvaluation =
  | { allowed: true }
  | {
      allowed: false;
      code:
        | "FORBIDDEN_STATUS_TRANSITION"
        | "BOOKING_NOT_STARTED"
        | "INVALID_STATUS_TRANSITION";
    };

export function evaluateBookingStatusTransition(params: {
  actorRole: "BARBER" | "ADMIN";
  currentStatus: BookingStatus;
  targetStatus: BookingStatus;
  startTimeMs: number;
  nowMs: number;
}): TransitionEvaluation {
  const { actorRole, currentStatus, targetStatus, startTimeMs, nowMs } = params;

  if (actorRole === "BARBER") {
    if (targetStatus === "CANCELLED") {
      return { allowed: false, code: "FORBIDDEN_STATUS_TRANSITION" };
    }
    if (!BARBER_TRANSITIONS[currentStatus].includes(targetStatus)) {
      return { allowed: false, code: "INVALID_STATUS_TRANSITION" };
    }
    if (nowMs < startTimeMs) {
      return { allowed: false, code: "BOOKING_NOT_STARTED" };
    }
    return { allowed: true };
  }

  if (!ADMIN_TRANSITIONS[currentStatus].includes(targetStatus)) {
    return { allowed: false, code: "INVALID_STATUS_TRANSITION" };
  }
  return { allowed: true };
}

export function getAllowedNextStatuses(params: {
  actorRole: "BARBER" | "ADMIN";
  currentStatus: BookingStatus;
  startTimeMs: number;
  nowMs: number;
}): BookingStatus[] {
  return BOOKING_STATUSES.filter(
    (targetStatus) =>
      evaluateBookingStatusTransition({ ...params, targetStatus }).allowed,
  );
}

export function canCustomerModifyBooking(params: {
  status: BookingStatus;
  startTimeMs: number;
  nowMs: number;
  cancelCutoffMinutes: number;
}): boolean {
  const { status, startTimeMs, nowMs, cancelCutoffMinutes } = params;
  if (status !== "CONFIRMED") {
    return false;
  }
  const cutoffMs = cancelCutoffMinutes * 60_000;
  return nowMs <= startTimeMs - cutoffMs;
}
