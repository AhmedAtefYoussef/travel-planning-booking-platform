import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  BOOKING_PROVIDERS,
  FLIGHT_BOOKING_CANCELLATIONS,
  FLIGHT_BOOKINGS_LOOKUP,
  FLIGHT_CHANGE_PAYABLE_BOOKING,
  FLIGHT_PAYABLE_BOOKING,
  HOTEL_PAYABLE_BOOKING,
  LINKABLE_BOOKINGS,
  PROVIDER_HOLDS,
  UPCOMING_BOOKINGS,
} from '../../common/contracts';
import { FlightsModule } from '../flights';
import { HotelsModule } from '../hotels';
import { AdminAnalyticsController } from './admin-analytics.controller';
import { AdminAnalyticsService } from './admin-analytics.service';
import { AdminBookingsController } from './admin-bookings.controller';
import { AdminBookingsService } from './admin-bookings.service';
import { FlightBookingsController } from './flight-bookings.controller';
import { FlightBookingsService } from './flight-bookings.service';
import { FlightCancellationsService } from './flight-cancellations.service';
import { BookingLifecycleService } from './booking-lifecycle.service';
import { BookingPoliciesController } from './booking-policies.controller';
import { BookingPoliciesService } from './booking-policies.service';
import { ReservationReviewsController } from './reservation-reviews.controller';
import { ReservationReviewsService } from './reservation-reviews.service';
import { BookingQueriesService } from './booking-queries.service';
import { HotelBookingsController } from './hotel-bookings.controller';
import { HotelBookingsService } from './hotel-bookings.service';
import {
  MyFlightBookingsController,
  MyHotelReservationsController,
} from './my-bookings.controller';
import { MyBookingsService } from './my-bookings.service';
import {
  FlightBooking,
  FlightBookingSchema,
} from './schemas/flight-booking.schema';
import { HoldGuard, HoldGuardSchema } from './schemas/hold-guard.schema';
import { FlightChangesController } from './flight-changes.controller';
import { FlightChangesService } from './flight-changes.service';
import {
  FlightChange,
  FlightChangeSchema,
} from './schemas/flight-change.schema';
import { FlightSeatsController } from './flight-seats.controller';
import { FlightSeatsService } from './flight-seats.service';
import {
  SeatAssignment,
  SeatAssignmentSchema,
} from './schemas/seat-assignment.schema';
import {
  AirlineFlightBookingsController,
  HotelReservationsController,
} from './provider-bookings.controller';
import { ProviderBookingsService } from './provider-bookings.service';
import { ProviderHoldsService } from './provider-holds.service';
import {
  HotelReservation,
  HotelReservationSchema,
} from './schemas/hotel-reservation.schema';

/**
 * Flight bookings and hotel reservations (TRVL-139, GEN-11; FLT-22/23, HTL-16/17/18 build on it).
 * Seats and nights are taken only through FLIGHT_INVENTORY and HOTEL_INVENTORY (ADR-0002).
 *
 * Global so the contract tokens it provides reach the modules that inject them as optional:
 * UPCOMING_BOOKINGS (users, ACC-12), FLIGHT_BOOKINGS_LOOKUP (flights, FLT-05) and
 * FLIGHT_BOOKING_CANCELLATIONS (flights, FLT-06) and LINKABLE_BOOKINGS (budgets, ITN-27).
 */
@Global()
@Module({
  imports: [
    FlightsModule,
    HotelsModule,
    MongooseModule.forFeature([
      { name: FlightBooking.name, schema: FlightBookingSchema },
      { name: HotelReservation.name, schema: HotelReservationSchema },
      { name: HoldGuard.name, schema: HoldGuardSchema },
      { name: SeatAssignment.name, schema: SeatAssignmentSchema },
      { name: FlightChange.name, schema: FlightChangeSchema },
    ]),
  ],
  controllers: [
    AdminAnalyticsController,
    AdminBookingsController,
    FlightBookingsController,
    FlightSeatsController,
    FlightChangesController,
    AirlineFlightBookingsController,
    HotelReservationsController,
    HotelBookingsController,
    ReservationReviewsController,
    BookingPoliciesController,
    MyFlightBookingsController,
    MyHotelReservationsController,
  ],
  providers: [
    AdminAnalyticsService,
    AdminBookingsService,
    BookingLifecycleService,
    ProviderBookingsService,
    FlightBookingsService,
    FlightSeatsService,
    FlightChangesService,
    {
      provide: FLIGHT_CHANGE_PAYABLE_BOOKING,
      useExisting: FlightChangesService,
    },
    { provide: FLIGHT_PAYABLE_BOOKING, useExisting: FlightBookingsService },
    HotelBookingsService,
    { provide: HOTEL_PAYABLE_BOOKING, useExisting: HotelBookingsService },
    ReservationReviewsService,
    BookingPoliciesService,
    BookingQueriesService,
    MyBookingsService,
    { provide: UPCOMING_BOOKINGS, useExisting: BookingQueriesService },
    { provide: FLIGHT_BOOKINGS_LOOKUP, useExisting: BookingQueriesService },
    { provide: BOOKING_PROVIDERS, useExisting: BookingQueriesService },
    { provide: LINKABLE_BOOKINGS, useExisting: BookingQueriesService },
    ProviderHoldsService,
    { provide: PROVIDER_HOLDS, useExisting: ProviderHoldsService },
    FlightCancellationsService,
    {
      provide: FLIGHT_BOOKING_CANCELLATIONS,
      useExisting: FlightCancellationsService,
    },
  ],
  exports: [
    BOOKING_PROVIDERS,
    LINKABLE_BOOKINGS,
    PROVIDER_HOLDS,
    UPCOMING_BOOKINGS,
    FLIGHT_BOOKINGS_LOOKUP,
    FLIGHT_BOOKING_CANCELLATIONS,
    FLIGHT_PAYABLE_BOOKING,
    FLIGHT_CHANGE_PAYABLE_BOOKING,
    HOTEL_PAYABLE_BOOKING,
  ],
})
export class BookingsModule {}
