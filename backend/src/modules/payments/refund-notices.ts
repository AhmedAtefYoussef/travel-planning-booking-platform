/**
 * The notifications and the API shape of a refund (PAY-03, TRVL-69): REFUND_ISSUED when it is recorded,
 * REFUND_UPDATED when it settles, and the RefundDto. Pure functions of a refund document.
 */
import {
  BookingType,
  NotificationType,
  RefundStatus,
  type NotificationInput,
} from '../../common/contracts';
import { formatMinor } from '../../common/utils/money';
import type { RefundDto } from './dto/refund.dto';
import type { RefundDocument } from './schemas/refund.schema';

function what(refund: RefundDocument): string {
  return refund.bookingType === BookingType.Hotel
    ? 'hotel reservation'
    : 'flight booking';
}

/**
 * Where the notice points. A flight change (FLT-27) has no page of its own (its id is not a booking id), so
 * its refunds link to the user's bookings list instead of a 404.
 */
function link(refund: RefundDocument): string {
  const id = refund.bookingId.toHexString();
  switch (refund.bookingType) {
    case BookingType.Flight:
      return `/bookings/flights/${id}`;
    case BookingType.FlightChange:
      return '/bookings';
    default:
      return `/bookings/hotels/${id}`;
  }
}

function money(refund: RefundDocument): string {
  return `${formatMinor(refund.amountMinor, refund.currency)} ${refund.currency}`;
}

/** REFUND_ISSUED: the refund was recorded (status Pending until the provider completes it). */
export function issuedNotice(refund: RefundDocument): NotificationInput {
  return {
    userId: refund.userId.toHexString(),
    type: NotificationType.RefundIssued,
    title: 'Refund issued',
    body: `A refund of ${money(refund)} (${refund.refundPercent}%) for your ${what(refund)} has been issued. Its status is Pending until the payment provider completes it.`,
    link: link(refund),
  };
}

/** REFUND_UPDATED: the refund settled as REFUNDED or FAILED. */
export function updatedNotice(refund: RefundDocument): NotificationInput {
  const done = refund.status === RefundStatus.Refunded;
  return {
    userId: refund.userId.toHexString(),
    type: NotificationType.RefundUpdated,
    title: done ? 'Refund completed' : 'Refund failed',
    body: done
      ? `Your refund of ${money(refund)} for your ${what(refund)} has been completed.`
      : `Your refund of ${money(refund)} for your ${what(refund)} could not be completed. Please contact support.`,
    link: link(refund),
  };
}

/** The refund as the API returns it. */
export function toRefundDto(r: RefundDocument): RefundDto {
  return {
    id: r.id,
    bookingType: r.bookingType,
    bookingId: r.bookingId.toHexString(),
    amountMinor: r.amountMinor,
    currency: r.currency,
    refundPercent: r.refundPercent,
    tierApplied: r.tierApplied
      ? {
          daysBefore: r.tierApplied.daysBefore,
          refundPercent: r.tierApplied.percent,
        }
      : null,
    reason: r.reason,
    status: r.status,
    ...(r.failureReason && { failureReason: r.failureReason }),
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}
