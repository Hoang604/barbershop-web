import {
  DAYS_OF_WEEK,
  SLOT_STEP_MINUTES,
  type DayOfWeek,
} from "./constants.js";

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

// Date.prototype.getUTCDay() maps Sunday=0 .. Saturday=6
const UTC_DAY_TO_DAY_OF_WEEK: readonly DayOfWeek[] = [
  "SUN",
  "MON",
  "TUE",
  "WED",
  "THU",
  "FRI",
  "SAT",
];

export function timeToMinutes(time: string): number {
  const match = TIME_PATTERN.exec(time);
  if (match === null) {
    throw new RangeError(`Invalid HH:mm time string: "${time}"`);
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours * 60 + minutes;
}

export function minutesToTime(totalMinutes: number): string {
  if (!Number.isInteger(totalMinutes) || totalMinutes < 0 || totalMinutes >= 1440) {
    throw new RangeError(
      `totalMinutes must be an integer between 0 and 1439, received ${totalMinutes}`,
    );
  }
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function isAlignedToSlotStep(minutes: number): boolean {
  return Number.isInteger(minutes) && minutes % SLOT_STEP_MINUTES === 0;
}

export function getDayOfWeek(date: string): DayOfWeek {
  const match = DATE_PATTERN.exec(date);
  if (match === null) {
    throw new RangeError(`Invalid YYYY-MM-DD date string: "${date}"`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    throw new RangeError(`Invalid calendar date: "${date}"`);
  }
  const dayIndex = utcDate.getUTCDay();
  const mapped = UTC_DAY_TO_DAY_OF_WEEK[dayIndex];
  if (mapped === undefined || !DAYS_OF_WEEK.includes(mapped)) {
    throw new RangeError(`Could not map day index ${dayIndex}`);
  }
  return mapped;
}

export function isTimeRangeWithinShopHours(
  startTime: string,
  endTime: string,
  shopOpenTime: string,
  shopCloseTime: string,
): boolean {
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  const open = timeToMinutes(shopOpenTime);
  const close = timeToMinutes(shopCloseTime);
  return start < end && start >= open && end <= close;
}

// Half-open [start, end) interval overlap check matching MySQL schema convention
export function intervalsOverlap(
  aStartMs: number,
  aEndMs: number,
  bStartMs: number,
  bEndMs: number,
): boolean {
  return aStartMs < bEndMs && aEndMs > bStartMs;
}
