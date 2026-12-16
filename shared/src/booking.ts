import { z } from "zod";
import {
  BARBER_TARGET_BOOKING_STATUSES,
  BOOKING_STATUSES,
  SLOT_STATUSES,
  SLOT_UNAVAILABLE_REASONS,
} from "./constants.js";
import {
  dateStringSchema,
  durationMinutesSchema,
  isoDateTimeSchema,
  nonNegativePriceSchema,
  phoneNumberSchema,
  positiveIntIdParamSchema,
  positiveIntIdSchema,
} from "./primitives.js";

export const bookingStatusSchema = z.enum(BOOKING_STATUSES);
export const barberTargetBookingStatusSchema = z.enum(
  BARBER_TARGET_BOOKING_STATUSES,
);
export const slotStatusSchema = z.enum(SLOT_STATUSES);
export const slotUnavailableReasonSchema = z.enum(SLOT_UNAVAILABLE_REASONS);

export const availabilityQuerySchema = z.object({
  serviceId: positiveIntIdParamSchema,
  barberId: positiveIntIdParamSchema,
  date: dateStringSchema,
});
export type AvailabilityQuery = z.infer<typeof availabilityQuerySchema>;

export const availabilitySlotSchema = z.object({
  startTime: isoDateTimeSchema,
  endTime: isoDateTimeSchema,
  status: slotStatusSchema,
  reason: slotUnavailableReasonSchema.nullable(),
});
export type AvailabilitySlot = z.infer<typeof availabilitySlotSchema>;

export const availabilityResponseSchema = z.object({
  date: dateStringSchema,
  barberId: positiveIntIdSchema,
  serviceId: positiveIntIdSchema,
  durationMinutes: durationMinutesSchema,
  isShopOpen: z.boolean(),
  holidayReason: z.string().nullable(),
  slots: z.array(availabilitySlotSchema),
});
export type AvailabilityResponse = z.infer<typeof availabilityResponseSchema>;

export const bookingCodeSchema = z.string().trim().min(4).max(32);

export const createBookingBodySchema = z.object({
  serviceId: positiveIntIdSchema,
  barberId: positiveIntIdSchema,
  startTime: isoDateTimeSchema,
  customerName: z.string().trim().min(1, "Customer name is required").max(100),
  phoneNumber: phoneNumberSchema,
  note: z.string().trim().max(255).nullable().optional(),
});
export type CreateBookingBody = z.infer<typeof createBookingBodySchema>;

export const guestVerificationBodySchema = z.object({
  bookingCode: bookingCodeSchema,
  phoneNumber: phoneNumberSchema,
});
export type GuestVerificationBody = z.infer<typeof guestVerificationBodySchema>;

export const guestLookupBodySchema = guestVerificationBodySchema;
export type GuestLookupBody = GuestVerificationBody;

export const guestCancelBodySchema = guestVerificationBodySchema;
export type GuestCancelBody = GuestVerificationBody;

export const linkGuestBookingBodySchema = guestVerificationBodySchema;
export type LinkGuestBookingBody = GuestVerificationBody;

export const guestRescheduleBodySchema = guestVerificationBodySchema.extend({
  barberId: positiveIntIdSchema,
  startTime: isoDateTimeSchema,
});
export type GuestRescheduleBody = z.infer<typeof guestRescheduleBodySchema>;

export const customerRescheduleBodySchema = z.object({
  barberId: positiveIntIdSchema,
  startTime: isoDateTimeSchema,
});
export type CustomerRescheduleBody = z.infer<typeof customerRescheduleBodySchema>;

export const listCustomerBookingsQuerySchema = z.object({
  status: bookingStatusSchema.optional(),
  from: dateStringSchema.optional(),
  to: dateStringSchema.optional(),
});
export type ListCustomerBookingsQuery = z.infer<
  typeof listCustomerBookingsQuerySchema
>;

export const listBarberBookingsQuerySchema = z.object({
  date: dateStringSchema.optional(),
  status: bookingStatusSchema.optional(),
});
export type ListBarberBookingsQuery = z.infer<
  typeof listBarberBookingsQuerySchema
>;

export const barberUpdateBookingStatusBodySchema = z.object({
  status: barberTargetBookingStatusSchema,
});
export type BarberUpdateBookingStatusBody = z.infer<
  typeof barberUpdateBookingStatusBodySchema
>;

export const listAdminBookingsQuerySchema = z.object({
  date: dateStringSchema.optional(),
  from: dateStringSchema.optional(),
  to: dateStringSchema.optional(),
  barberId: positiveIntIdParamSchema.optional(),
  status: bookingStatusSchema.optional(),
  phone: z.string().trim().min(1).max(15).optional(),
});
export type ListAdminBookingsQuery = z.infer<typeof listAdminBookingsQuerySchema>;

export const adminUpdateBookingStatusBodySchema = z.object({
  status: bookingStatusSchema,
});
export type AdminUpdateBookingStatusBody = z.infer<
  typeof adminUpdateBookingStatusBodySchema
>;

export const bookingResponseSchema = z.object({
  id: positiveIntIdSchema,
  bookingCode: z.string(),
  barberId: positiveIntIdSchema,
  barberName: z.string(),
  customerId: positiveIntIdSchema.nullable(),
  customerName: z.string(),
  customerPhoneNumber: z.string(),
  note: z.string().nullable(),
  serviceId: positiveIntIdSchema,
  serviceName: z.string(),
  servicePrice: nonNegativePriceSchema,
  durationMinutes: durationMinutesSchema,
  status: bookingStatusSchema,
  startTime: isoDateTimeSchema,
  endTime: isoDateTimeSchema,
  canCancel: z.boolean().optional(),
  canReschedule: z.boolean().optional(),
});
export type BookingResponse = z.infer<typeof bookingResponseSchema>;

export const guestBookingStorageItemSchema = z.object({
  bookingCode: bookingCodeSchema,
  phoneNumber: phoneNumberSchema,
  createdAt: isoDateTimeSchema,
});
export type GuestBookingStorageItem = z.infer<
  typeof guestBookingStorageItemSchema
>;
