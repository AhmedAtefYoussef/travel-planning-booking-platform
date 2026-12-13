/**
 * Booking lookups owned by the bookings module: upcoming bookings (ACC-12, ACC-15), linkable bookings for
 * itinerary days (ITN-27), the providers behind a booking and their unpaid holds (ACC-15, FLT-06), and
 * payment intent cancellation (PAY-01). Types only, no behaviour.
 * Register under UPCOMING_BOOKINGS, LINKABLE_BOOKINGS, BOOKING_PROVIDERS, PROVIDER_HOLDS, PAYMENT_INTENTS.
 */

import type { ClientSession } from 'mongoose';
import type { ProviderType } from '../auth/auth.types';
import type { BookingStatus, BookingType } from './booking.contract';
import type { ConfirmedFlightBooking } from './flights.contract';

/* ----------------------------------------------------------------------------------------------
 * Upcoming bookings (ACC-12 needs it). The bookings module provides it under UPCOMING_BOOKINGS as one
 * provider covering flights and hotels. The users module requires it: an app without it fails at boot
 * rather than letting deactivation ignore bookings.
 * -------------------------------------------------------------------------------------------- */

export interface UpcomingBookings {
  /**
   * How many of the user's bookings block self-deactivation (ACC-12), counting flights and hotels:
   * Confirmed (GEN-11) and not yet finished (endsAt after `now`; a trip in progress still counts), plus
   * Pending Payment within an unexpired hold, because a payment made just before deactivating can still
   * be confirmed by the webhook. Throws on a malformed id (fail closed).
   */
  countUpcomingConfirmed(userId: string, now: Date): Promise<number>;
  /**
   * ACC-15: the Confirmed, not yet finished bookings (endsAt after `now`) on one airline (any segment)
   * or hotel, so a provider deactivation can tell those travellers their booking stays valid.
   * Throws on a malformed id (fail closed).
   */
  liveBookingsOf(
    providerType: ProviderType,
    providerId: string,
    now: Date,
    session?: ClientSession,
  ): Promise<ConfirmedFlightBooking[]>;
}

/* ----------------------------------------------------------------------------------------------
 * Bookings a traveller can link to an itinerary day (ITN-27, bookings -> budgets). The bookings module
 * provides it under LINKABLE_BOOKINGS; the budgets module never reads the booking collections itself.
 * -------------------------------------------------------------------------------------------- */

export interface LinkableBooking {
  type: BookingType;
  id: string;
  status: BookingStatus;
  /** Booking reference once confirmed (FLT-23, HTL-17), else null. */
  reference: string | null;
  totalMinor: number;
  currency: string;
  /** Flights: the outbound leg's departure and arrival airports (IATA). */
  fromAirport?: string;
  toAirport?: string;
  /** Hotels: the hotel and the stay. */
  hotelName?: string;
  checkIn?: string;
  checkOut?: string;
  nights?: number;
}

export interface LinkableBookings {
  /** The user's own booking, or null when it does not exist, is not theirs or the id is malformed. */
  findOwned(
    userId: string,
    type: BookingType,
    bookingId: string,
  ): Promise<LinkableBooking | null>;
}

/* ----------------------------------------------------------------------------------------------
 * Providers behind a booking (ACC-15). The bookings module provides these; payments asks which
 * providers a booking depends on (BOOKING_PROVIDERS) to refuse paying for a deactivated one, and the
 * admin module ends a deactivated provider's unpaid holds (PROVIDER_HOLDS).
 * -------------------------------------------------------------------------------------------- */

export interface BookingProviderRefs {
  providerType: ProviderType;
  /** The hotel, or every airline on the booking's segments. */
  providerIds: string[];
}

export interface BookingProviders {
  /** The providers of a booking, or null when the booking does not exist (or the id is malformed). */
  providersOf(
    bookingType: BookingType,
    bookingId: string,
  ): Promise<BookingProviderRefs | null>;
}

export interface ReleasedHold {
  bookingType: BookingType;
  bookingId: string;
  /** The account that held it; it receives the in-app notice. */
  userId: string;
}

export interface ProviderHolds {
  /**
   * ACC-15: ends every unpaid (Pending Payment) hold on this airline (any segment) or hotel: each goes
   * to Expired, its seats or nights are given back and its open PaymentIntent is cancelled. One hold
   * failing is logged and skipped. Returns the holds released. Safe to call again.
   */
  releaseHoldsOf(
    providerType: ProviderType,
    providerId: string,
  ): Promise<ReleasedHold[]>;
}

/**
 * The payments module provides it under PAYMENT_INTENTS (PAY-01): cancels the PaymentIntent of a hold
 * that was released before its 10 minutes ended (FLT-06, ACC-15). Never throws: a failure is logged and
 * the expiry job stays the safety net. Idempotent.
 */
export interface PaymentIntents {
  cancelOpenIntentForBooking(
    bookingType: BookingType,
    bookingId: string,
  ): Promise<void>;
}
