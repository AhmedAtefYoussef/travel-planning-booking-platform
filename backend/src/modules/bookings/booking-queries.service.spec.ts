import { Types } from 'mongoose';
import { BookingStatus, BookingType } from '../../common/contracts';
import { BookingQueriesService } from './booking-queries.service';
import type { FlightBooking } from './schemas/flight-booking.schema';
import type { HotelReservation } from './schemas/hotel-reservation.schema';
import type { Model } from 'mongoose';

/** A `findOne(...).lean().exec()` stand-in that records the filter it was given. */
const model = (doc: object | null) => {
  const findOne = jest.fn(() => ({
    lean: () => ({ exec: () => Promise.resolve(doc) }),
  }));
  return { findOne };
};

/** ITN-27: LINKABLE_BOOKINGS reads only the caller's own booking, in the collection its type names. */
describe('BookingQueriesService.findOwned (ITN-27)', () => {
  const userId = new Types.ObjectId().toHexString();
  const flightId = new Types.ObjectId();
  const hotelId = new Types.ObjectId();
  const flights = model({
    _id: flightId,
    status: BookingStatus.Confirmed,
    reference: 'FLT-ABC123',
    totalMinor: 450000,
    currency: 'EGP',
    segments: [
      { from: 'CAI', to: 'CDG' },
      { from: 'CDG', to: 'CAI' },
    ],
  });
  const hotels = model({
    _id: hotelId,
    status: BookingStatus.Completed,
    totalMinor: 90000,
    currency: 'EUR',
    hotelName: 'Seine View',
    checkIn: '2027-03-02',
    checkOut: '2027-03-05',
    nights: 3,
  });
  const service = new BookingQueriesService(
    flights as unknown as Model<FlightBooking>,
    hotels as unknown as Model<HotelReservation>,
    {} as never,
  );

  it('reads a flight by id and owner, with its outbound airports', async () => {
    await expect(
      service.findOwned(userId, BookingType.Flight, flightId.toHexString()),
    ).resolves.toEqual({
      type: BookingType.Flight,
      id: flightId.toHexString(),
      status: BookingStatus.Confirmed,
      reference: 'FLT-ABC123',
      totalMinor: 450000,
      currency: 'EGP',
      fromAirport: 'CAI',
      toAirport: 'CDG',
    });
    expect(flights.findOne).toHaveBeenCalledWith({
      _id: flightId,
      userId: new Types.ObjectId(userId),
    });
    expect(hotels.findOne).not.toHaveBeenCalled();
  });

  it('reads a hotel reservation with its stay, and a missing reference as null', async () => {
    await expect(
      service.findOwned(userId, BookingType.Hotel, hotelId.toHexString()),
    ).resolves.toEqual({
      type: BookingType.Hotel,
      id: hotelId.toHexString(),
      status: BookingStatus.Completed,
      reference: null,
      totalMinor: 90000,
      currency: 'EUR',
      hotelName: 'Seine View',
      checkIn: '2027-03-02',
      checkOut: '2027-03-05',
      nights: 3,
    });
  });

  it('answers null for a malformed id without querying', async () => {
    flights.findOne.mockClear();
    await expect(
      service.findOwned(userId, BookingType.Flight, 'not-an-id'),
    ).resolves.toBeNull();
    expect(flights.findOne).not.toHaveBeenCalled();
  });
});
