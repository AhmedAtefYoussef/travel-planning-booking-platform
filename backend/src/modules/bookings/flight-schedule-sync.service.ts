import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import {
  BookingStatus,
  type FlightBookingSchedule,
} from '../../common/contracts';
import { FlightBooking } from './schemas/flight-booking.schema';

/**
 * FLT-05, provided under FLIGHT_BOOKING_SCHEDULE: a booking copies its flights' times at hold time
 * (FLT-12), and the cancel window, refund tier, completion job and e-ticket read those copies. When a
 * moderator moves a flight, the copies on its Pending Payment and Confirmed bookings follow in one
 * atomic update per booking: the matching segments first, then startsAt/endsAt from the segments, so a
 * round trip changes only the end that belongs to the flight that moved.
 */
@Injectable()
export class FlightScheduleSyncService implements FlightBookingSchedule {
  constructor(
    @InjectModel(FlightBooking.name)
    private readonly bookings: Model<FlightBooking>,
  ) {}

  async syncFlightTimes(
    flightId: string,
    times: { departureUtc: Date; arrivalUtc: Date },
    session?: ClientSession,
  ): Promise<number> {
    if (!Types.ObjectId.isValid(flightId)) {
      throw new Error(`Invalid flight id: ${JSON.stringify(flightId)}`);
    }
    const id = new Types.ObjectId(flightId);
    const res = await this.bookings
      .updateMany(
        {
          'segments.flightId': id,
          status: {
            $in: [BookingStatus.PendingPayment, BookingStatus.Confirmed],
          },
        },
        [
          {
            $set: {
              segments: {
                $map: {
                  input: '$segments',
                  as: 's',
                  in: {
                    $cond: [
                      { $eq: ['$$s.flightId', id] },
                      {
                        $mergeObjects: [
                          '$$s',
                          {
                            departureUtc: times.departureUtc,
                            arrivalUtc: times.arrivalUtc,
                          },
                        ],
                      },
                      '$$s',
                    ],
                  },
                },
              },
            },
          },
          {
            $set: {
              startsAt: { $arrayElemAt: ['$segments.departureUtc', 0] },
              endsAt: { $arrayElemAt: ['$segments.arrivalUtc', -1] },
            },
          },
        ],
        { session },
      )
      .exec();
    return res.modifiedCount;
  }
}
