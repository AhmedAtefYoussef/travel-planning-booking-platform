/**
 * Pure presentation of a flight booking: the response DTO and the wording of its in-app notices. No I/O.
 *
 * Requirements: FLT-21 (booking summary), FLT-23 (confirmation notice), FLT-26 (cancellation notice and
 * refund line), PAY-03 (refund block), PAY-04 (amounts in the platform currency), GEN-06 (local times).
 */
import type { RefundQuote, RefundSummary } from '../../common/contracts';
import { formatMinor } from '../../common/utils/money';
import type { FlightBookingDto } from './dto/flight-booking.dto';
import { localTimes } from './flight-local-times';
import type {
  FlightBooking,
  FlightBookingDocument,
  FlightSegment,
} from './schemas/flight-booking.schema';

/** "CDG -> HND -> CDG, flights HQ100 / HQ101": the route and flight numbers shown in notices. */
export function trip(segments: readonly FlightSegment[]): string {
  const route = [segments[0].from, ...segments.map((s) => s.to)].join(' -> ');
  const flights = segments.map((s) => s.flightNumber).join(' / ');
  return `${route}, flight${segments.length > 1 ? 's' : ''} ${flights}`;
}

/** The refund sentence of the BOOKING_CANCELLED notice (amounts in the platform currency, PAY-04). */
export function refundLine(quote: RefundQuote): string {
  return quote.amountMinor > 0
    ? `Refund: ${formatMinor(quote.amountMinor, quote.currency)} ${quote.currency} (${quote.refundPercent}%).`
    : 'No refund applies under the cancellation policy you accepted.';
}

/** The notice a user gets once their booking is paid and confirmed (FLT-23). */
export function confirmedNotice(
  b: Pick<FlightBookingDocument, 'reference' | 'segments' | 'passengers'>,
  localDeparture: string,
): { title: string; body: string } {
  const people = b.passengers.length;
  return {
    title: `Flight booking ${b.reference} confirmed`,
    body: `${trip(b.segments)}, departs ${localDeparture}; ${people} passenger${people === 1 ? '' : 's'}.`,
  };
}

/** The cancellation notice: the user's own cancellation, or one caused by the airline (FLT-06). */
export function cancelledNotice(
  b: Pick<FlightBooking, 'reference' | 'segments'>,
  byUser: boolean,
  total: RefundQuote,
): { title: string; body: string } {
  if (byUser) {
    return {
      title: `Flight booking ${b.reference} cancelled`,
      body: `${trip(b.segments)}, is cancelled and its seats are released. ${refundLine(total)}`,
    };
  }
  return {
    // FLT-06: the airline cancelled a flight of this booking.
    title: `Flight booking ${b.reference} cancelled by the airline`,
    body: `The airline cancelled a flight of ${trip(b.segments)}, so this booking is cancelled. ${refundLine(total)}`,
  };
}

/** The booking as the API returns it, with the refund block (PAY-03) and airport-local times (GEN-06). */
export function toDto(
  b: FlightBookingDocument,
  refund: RefundSummary | null = null,
  zones: ReadonlyMap<string, string> = new Map(),
): FlightBookingDto {
  return {
    id: b.id,
    status: b.status,
    tripType: b.tripType,
    segments: b.segments.map((s) => ({
      flightId: s.flightId.toHexString(),
      cabinId: s.cabinId.toHexString(),
      cabinClass: s.cabinClass,
      flightNumber: s.flightNumber,
      from: s.from,
      to: s.to,
      departureUtc: s.departureUtc,
      arrivalUtc: s.arrivalUtc,
      ...localTimes(s, zones),
      seats: s.seats,
      fareMinor: s.fareMinor,
    })),
    passengers: b.passengers.map((p) => ({
      type: p.type,
      firstName: p.firstName,
      lastName: p.lastName,
      dateOfBirth: p.dateOfBirth,
      documentNumber: p.documentNumber,
      extraBags: p.extraBags,
      extraBagsWeightKg: p.extraBagsWeightKg ?? null,
    })),
    totalMinor: b.totalMinor,
    currency: b.currency,
    holdExpiresAt: b.holdExpiresAt,
    reference: b.reference,
    refund,
    createdAt: b.createdAt,
  };
}
