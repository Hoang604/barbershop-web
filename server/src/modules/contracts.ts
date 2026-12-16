import type { PoolConnection } from "mysql2/promise";
import type {
  BookingStatus,
  ShopConfig,
  WeeklyScheduleDay,
} from "@barbershop/shared";

export type TimeInterval = {
  start: Date;
  end: Date;
};

export type EffectiveWorkingWindowsResult = {
  isShopOpen: boolean;
  closedReason: "SHOP_CLOSED" | "HOLIDAY" | null;
  holidayReason: string | null;
  shopConfig: ShopConfig;
  windows: TimeInterval[];
};

export interface BarberAvailabilityPolicy {
  getEffectiveWorkingWindows(
    conn: PoolConnection,
    barberId: number,
    date: string,
  ): Promise<EffectiveWorkingWindowsResult>;
  assertIntervalWithinWorkingHours(
    conn: PoolConnection,
    barberId: number,
    startTime: Date,
    endTime: Date,
  ): Promise<void>;
}

export type ConflictingBookingSummary = {
  id: number;
  bookingCode: string;
  startTime: string;
  endTime: string;
  status: BookingStatus;
};

export interface BookingConflictQueries {
  findActiveBookingsForBarber(
    conn: PoolConnection,
    barberId: number,
  ): Promise<ConflictingBookingSummary[]>;
  findActiveBookingsInDate(
    conn: PoolConnection,
    closedDate: string,
  ): Promise<ConflictingBookingSummary[]>;
  findActiveBookingsOverlappingRange(
    conn: PoolConnection,
    barberId: number,
    startTime: Date,
    endTime: Date,
  ): Promise<ConflictingBookingSummary[]>;
  findFutureActiveBookingsOutsideWeeklySchedule(
    conn: PoolConnection,
    barberId: number,
    weeklySchedule: readonly WeeklyScheduleDay[],
    shopConfig: ShopConfig,
  ): Promise<ConflictingBookingSummary[]>;
}
