import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ProviderType } from '../../common/auth/auth.types';
import {
  BookingStatus,
  BookingType,
  PAYMENT_INTENTS,
  type PaymentIntents,
  type ProviderHolds,
  type ReleasedHold,
} from '../../common/contracts';
import { FlightBookingsService } from './flight-bookings.service';
import { HotelBookingsService } from './hotel-bookings.service';
import { FlightBooking } from './schemas/flight-booking.schema';
import { HotelReservation } from './schemas/hotel-reservation.schema';

/**
 * ACC-15, provided under PROVIDER_HOLDS: when an admin deactivates an airline or hotel, its unpaid holds
 * are ended at once. Each one is expired (seats or nights go back) and its open PaymentIntent is
 * cancelled (PAY-01), so a hold made before the deactivation can no longer be paid. Confirmed bookings
 * are never touched. Run after the deactivation commits: the payment gate refuses a deactivated provider
 * on its own, so a hold this sweep misses still cannot be paid, and a repeat call picks it up.
 */
@Injectable()
export class ProviderHoldsService implements ProviderHolds {
  private readonly logger = new Logger(ProviderHoldsService.name);

  constructor(
    @InjectModel(FlightBooking.name)
    private readonly flights: Model<FlightBooking>,
    @InjectModel(HotelReservation.name)
    private readonly hotels: Model<HotelReservation>,
    private readonly flightBookings: FlightBookingsService,
    private readonly hotelBookings: HotelBookingsService,
    @Inject(PAYMENT_INTENTS) private readonly intents: PaymentIntents,
  ) {}

  async releaseHoldsOf(
    providerType: ProviderType,
    providerId: string,
  ): Promise<ReleasedHold[]> {
    if (!Types.ObjectId.isValid(providerId)) {
      throw new Error(`Invalid provider id: ${JSON.stringify(providerId)}`);
    }
    const id = new Types.ObjectId(providerId);
    const pending = { status: BookingStatus.PendingPayment };
    const isAirline = providerType === ProviderType.Airline;
    const bookingType = isAirline ? BookingType.Flight : BookingType.Hotel;
    const holds = isAirline
      ? await this.flights
          .find({ ...pending, 'segments.airlineId': id }, { userId: 1 })
          .lean()
          .exec()
      : await this.hotels
          .find({ ...pending, hotelId: id }, { userId: 1 })
          .lean()
          .exec();

    const released: ReleasedHold[] = [];
    for (const hold of holds) {
      const bookingId = hold._id.toHexString();
      try {
        const moved = isAirline
          ? await this.flightBookings.releaseHold(bookingId)
          : await this.hotelBookings.releaseHold(bookingId);
        if (!moved) continue;
        released.push({
          bookingType,
          bookingId,
          userId: hold.userId.toHexString(),
        });
        // Never throws; the expiry job is the safety net.
        await this.intents.cancelOpenIntentForBooking(bookingType, bookingId);
      } catch (e) {
        this.logger.error(
          `ACC-15: releasing ${bookingType} hold ${bookingId} of deactivated provider ${providerId} failed; the payment gate still refuses it`,
          e instanceof Error ? e.stack : String(e),
        );
      }
    }
    return released;
  }
}
