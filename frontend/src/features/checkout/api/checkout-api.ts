import { api, unwrap } from '@/shared/api/client';
import { downloadFile } from '@/shared/api/download';
import { isApiError } from '@/shared/api/errors';
import type { Schemas } from '@/shared/api/types';
import { KINDS, type CheckoutKind } from '../model/kinds';
import type { HotelBookingBody } from '../model/rooms';

export type FlightBooking = Schemas['FlightBookingDto'];
export type HotelReservation = Schemas['HotelReservationDto'];
export type BookingPolicies = Schemas['BookingPoliciesDto'];
export type Payment = Schemas['PaymentDto'];

export type Booking =
  | { kind: 'flight'; data: FlightBooking }
  | { kind: 'hotel'; data: HotelReservation };

/** GET the booking the user is paying for (owner only; anyone else gets 404, ACC-11). */
export async function getBooking(
  kind: CheckoutKind,
  id: string,
): Promise<Booking> {
  const params = { params: { path: { id } } };
  return kind === 'flight'
    ? { kind, data: await unwrap(api.GET('/api/flight-bookings/{id}', params)) }
    : { kind, data: await unwrap(api.GET('/api/hotel-bookings/{id}', params)) };
}

/** PAY-02: the provider policies that apply to this booking, with a version fingerprint. */
export function getPolicies(
  kind: CheckoutKind,
  id: string,
): Promise<BookingPolicies> {
  return unwrap(
    api.GET('/api/bookings/{type}/{id}/policies', {
      params: { path: { type: KINDS[kind].policiesType, id } },
    }),
  );
}

/**
 * PAY-02: records the acceptance (the API stores it with a timestamp). `version` proves the user saw
 * the current terms; the API answers 409 POLICIES_CHANGED if they changed in the meantime.
 */
export function acceptPolicies(
  kind: CheckoutKind,
  id: string,
  version: string,
): Promise<BookingPolicies> {
  return unwrap(
    api.POST('/api/bookings/{type}/{id}/accept-policies', {
      params: { path: { type: KINDS[kind].policiesType, id } },
      body: { accepted: true, version },
    }),
  );
}

/**
 * PAY-01: opens (or returns the already open) Stripe PaymentIntent for the booking. Safe to call again
 * after a reload: the API returns the same payment while it can still be paid.
 */
export function startPayment(
  kind: CheckoutKind,
  bookingId: string,
): Promise<Payment> {
  const key = `${kind}:${bookingId}`;
  const pending = openingPayment.get(key);
  if (pending) return pending;
  const request = createPayment(kind, bookingId).finally(() =>
    openingPayment.delete(key),
  );
  openingPayment.set(key, request);
  return request;
}

/** How long to wait before asking again when another request is already creating this payment. */
export const PAYMENT_IN_PROGRESS_RETRY_MS = 1000;

/**
 * One POST /api/payments in flight per booking. React StrictMode runs the effect that opens the payment
 * twice in development, and a double click or a remount could do the same in production; callers that
 * arrive while a request is open share it instead of creating a second PaymentIntent.
 */
const openingPayment = new Map<string, Promise<Payment>>();

function postPayment(kind: CheckoutKind, bookingId: string): Promise<Payment> {
  return unwrap(
    api.POST('/api/payments', {
      body: { bookingType: KINDS[kind].paymentType, bookingId },
    }),
  );
}

/**
 * The API answers 409 PAYMENT_IN_PROGRESS while another request is creating the payment for this
 * booking (a second tab, say). That request finishes within moments, so ask once more before giving up:
 * the API then returns the payment the other request created.
 */
async function createPayment(
  kind: CheckoutKind,
  bookingId: string,
): Promise<Payment> {
  try {
    return await postPayment(kind, bookingId);
  } catch (e) {
    if (!isApiError(e) || (e.code as string) !== 'PAYMENT_IN_PROGRESS') throw e;
    await new Promise((resolve) =>
      setTimeout(resolve, PAYMENT_IN_PROGRESS_RETRY_MS),
    );
    return postPayment(kind, bookingId);
  }
}

/** PAY-01 retry after a failed attempt. The response may be a new payment (new id): use it. */
export function retryPayment(paymentId: string): Promise<Payment> {
  return unwrap(
    api.POST('/api/payments/{id}/retry', {
      params: { path: { id: paymentId } },
    }),
  );
}

export type FlightQuote = Schemas['FlightQuoteDto'];
export type FlightBookingRequest = Schemas['FlightBookingRequestDto'];

/** FLT-21: prices the selection (fares, infant fares, extra bags, total) without holding anything. */
export function quoteFlight(
  body: FlightBookingRequest,
  signal?: AbortSignal,
): Promise<FlightQuote> {
  return unwrap(api.POST('/api/flight-bookings/quote', { body, signal }));
}

/** FLT-22: holds the seats for 10 minutes and creates the booking in PENDING_PAYMENT. */
export function holdFlight(body: FlightBookingRequest): Promise<FlightBooking> {
  return unwrap(api.POST('/api/flight-bookings/hold', { body }));
}

/** HTL-16/HTL-18: holds the rooms for 10 minutes and creates the reservation in PENDING_PAYMENT. */
export function holdHotel(body: HotelBookingBody): Promise<HotelReservation> {
  return unwrap(api.POST('/api/hotel-bookings', { body }));
}

/** FLT-23: downloads the e-ticket PDF through the API client, so an expired session is refreshed first. */
export function downloadETicket(bookingId: string): Promise<void> {
  return downloadFile(
    api.GET('/api/flight-bookings/{id}/e-ticket', {
      params: { path: { id: bookingId } },
      parseAs: 'blob',
    }),
    'e-ticket.pdf',
  );
}
