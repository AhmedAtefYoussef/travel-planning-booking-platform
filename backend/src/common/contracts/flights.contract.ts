/**
 * Flights contracts: one-way search (FLT-11, FLT-12, FLT-15; reused by ITN-25), the flight bookings lookup
 * and cancellation sweep (FLT-05, FLT-06) and the seat inventory (FLT-22). Types only, no behaviour.
 * Register under FLIGHTS_SEARCH, FLIGHT_BOOKINGS_LOOKUP, FLIGHT_BOOKING_CANCELLATIONS, FLIGHT_INVENTORY.
 */

import type { ClientSession } from 'mongoose';
import type { Page } from '../pagination/pagination';
import type { AirlinePolicySnapshot } from './policies.contract';

/* ----------------------------------------------------------------------------------------------
 * Search (FLT-11/FLT-12/FLT-15 by Joudy & Ahmed, HTL-11/HTL-12 by Sandra) reused by itineraries
 * (ITN-25, ITN-26 by Sarah). Register under FLIGHTS_SEARCH / HOTELS_SEARCH.
 * -------------------------------------------------------------------------------------------- */

export type CabinClass = 'ECONOMY' | 'PREMIUM_ECONOMY' | 'BUSINESS' | 'FIRST';

export interface FlightSearchQuery {
  /** IATA codes from the reference airports (FLT-02). */
  from: string;
  to: string;
  /** Local departure date at the origin airport, YYYY-MM-DD (FLT-11). */
  departureDate: string;
  /**
   * Refused by search() (a 400 on returnDate): the contract is one way. Round trips are two searches,
   * or GET /api/flights/search/round-trip (FLT-12).
   */
  returnDate?: string;
  adults: number;
  children?: number;
  infants?: number;
  cabinClass?: CabinClass;
  /** FLT-15: inclusive range on the fare per passenger, minor units. */
  minPriceMinor?: number;
  maxPriceMinor?: number;
  sort?: 'price' | 'duration' | 'departure';
  page: number;
}

export interface FlightSearchResult {
  flightId: string;
  airlineId: string;
  flightNumber: string;
  from: string;
  to: string;
  /** UTC instants; display with the airport time zones (GEN-06). */
  departureUtc: Date;
  arrivalUtc: Date;
  durationMinutes: number;
  cabinClass: CabinClass;
  seatsLeft: number;
  /** Total for the requested passengers, minor units (PAY-04). */
  totalPriceMinor: number;
}

export interface FlightsSearch {
  search(query: FlightSearchQuery): Promise<Page<FlightSearchResult>>;
}

/* ----------------------------------------------------------------------------------------------
 * Flight bookings lookup (FLT-05 needs it; Karim's flight-bookings module provides it).
 * Register under FLIGHT_BOOKINGS_LOOKUP. Until it is provided, schedule changes are saved but no
 * notifications are sent (the flights module injects it as optional and logs a warning).
 * -------------------------------------------------------------------------------------------- */

export interface ConfirmedFlightBooking {
  bookingId: string;
  /** The account that made the booking; it receives the in-app notification. */
  userId: string;
}

export interface FlightBookingsLookup {
  /** Bookings on this flight whose status is Confirmed (GEN-11). */
  confirmedBookings(flightId: string): Promise<ConfirmedFlightBooking[]>;
  /**
   * FLT-05: whether the flight has ever had a booking, whatever its status now (Pending Payment,
   * Confirmed, Completed, Cancelled). An Expired hold never became a booking, so it does not count.
   */
  hasEverBeenBooked(flightId: string): Promise<boolean>;
  /**
   * FLT-05: copy a flight's new times into the Pending Payment and Confirmed bookings that hold it
   * (the segment times, and the booking's startsAt/endsAt). Completion (GEN-11), the cancellation
   * window and refund tier (FLT-26), My bookings grouping (FLT-25) and the e-ticket (FLT-23) all read
   * those copies. Idempotent: returns how many bookings changed, 0 when all were already in sync.
   */
  syncFlightTimes(
    flightId: string,
    departureUtc: Date,
    arrivalUtc: Date,
  ): Promise<number>;
}

/* ----------------------------------------------------------------------------------------------
 * Flight booking cancellations (FLT-06). The bookings module provides it under
 * FLIGHT_BOOKING_CANCELLATIONS; the flights module calls it right after it marks a flight Cancelled.
 * It is required (not optional): a flight must never be cancelled without its bookings and refunds.
 * -------------------------------------------------------------------------------------------- */

/** What one sweep over a cancelled flight's bookings did. */
export interface FlightCancellationOutcome {
  /** Confirmed bookings now Cancelled, each with its 100% refund and notification (PAY-03, GEN-01). */
  bookingsCancelled: number;
  /** Of those, how many recorded a refund (a booking paid 0 records none). */
  refundsRecorded: number;
  /** Unpaid holds ended (Pending Payment -> Expired) with their seats released. */
  holdsReleased: number;
  /** Bookings or holds that failed and are left as they were; sweeping again retries them. */
  failed: number;
}

export interface FlightBookingCancellations {
  /**
   * FLT-06: for a flight that is already Cancelled, first ends every unpaid hold on it (Pending Payment
   * -> Expired, seats released: a hold can no longer be confirmed, and a payment captured later is
   * refunded in full by PAY-01), then cancels every Confirmed booking on it as the provider (100%
   * refund, BOOKING_CANCELLED notice; a round trip is cancelled as a whole). Each booking is its own
   * transaction; one failing is logged and counted, never stops the others. Idempotent: a second sweep
   * finds nothing left to do, or retries what failed.
   */
  cancelAllForFlight(
    flightId: string,
    now?: Date,
  ): Promise<FlightCancellationOutcome>;
}

/* ----------------------------------------------------------------------------------------------
 * Flight inventory (FLT-22). The flights module owns the seat counters; bookings reserve and release
 * seats only through this contract, inside the caller's transaction (ADR-0002). Register under
 * FLIGHT_INVENTORY.
 * -------------------------------------------------------------------------------------------- */

export interface BookableCabin {
  flightId: string;
  airlineId: string;
  flightNumber: string;
  /** IATA codes. */
  from: string;
  to: string;
  departureUtc: Date;
  arrivalUtc: Date;
  /** Departure date in the departure airport's zone, YYYY-MM-DD (passenger ages are taken on it). */
  departureLocalDate: string;
  cabinId: string;
  cabinClass: CabinClass;
  /** Fare per adult or child seat, minor units. */
  fareMinor: number;
  seatsAvailable: number;
  /** FLT-28: the cabin's capacity, from which the seat map is laid out. */
  totalSeats: number;
  /** FLT-08: null when the airline sells no extra bags. */
  extraBaggage: {
    pricePerBagMinor: number;
    maxExtraBagsPerPassenger: number;
  } | null;
  /** FLT-04/FLT-08: the cabin's weight limit per bag, which also applies to each extra bag. */
  maxKgPerBag: number;
  /**
   * Why it cannot be booked now (flight not Scheduled, already departed, airline deactivated), or null
   * when it can.
   */
  unavailableReason: string | null;
}

export interface FlightInventory {
  /** The flight and cabin as a booking needs them, or null when either does not exist. */
  getBookableCabin(
    flightId: string,
    cabinId: string,
    now: Date,
  ): Promise<BookableCabin | null>;
  /**
   * Atomically takes `seats` seats only if that many remain on a Scheduled flight (one conditional
   * update). Returns false, changing nothing, when they do not.
   */
  reserveSeats(
    flightId: string,
    cabinId: string,
    seats: number,
    session?: ClientSession,
  ): Promise<boolean>;
  /** PAY-02: the airline's current terms for this flight and cabin, or null when either is gone. */
  getAirlinePolicy(
    flightId: string,
    cabinId: string,
  ): Promise<AirlinePolicySnapshot | null>;
  /**
   * Gives seats back after an expired hold or a cancellation. Returns false when the flight or cabin no
   * longer exists, so the caller can report it instead of silently losing the seats.
   */
  releaseSeats(
    flightId: string,
    cabinId: string,
    seats: number,
    session?: ClientSession,
  ): Promise<boolean>;
}
