import { Types } from 'mongoose';
import { ProviderType } from '../../common/auth/auth.types';
import { BookingStatus } from '../../common/contracts';
import { BookingQueriesService } from './booking-queries.service';
import { ProviderHoldsService } from './provider-holds.service';

const PROVIDER = new Types.ObjectId();
const lean = <T>(rows: T) => ({
  lean: () => ({ exec: () => Promise.resolve(rows) }),
});
const row = () => ({
  _id: new Types.ObjectId(),
  userId: new Types.ObjectId(),
});

function setup(flightRows: object[] = [], hotelRows: object[] = []) {
  const flights = { find: jest.fn(() => lean(flightRows)) };
  const hotels = { find: jest.fn(() => lean(hotelRows)) };
  const flightBookings = { releaseHold: jest.fn().mockResolvedValue(true) };
  const hotelBookings = { releaseHold: jest.fn().mockResolvedValue(true) };
  const intents = {
    cancelOpenIntentForBooking: jest.fn().mockResolvedValue(undefined),
  };
  const service = new ProviderHoldsService(
    flights as never,
    hotels as never,
    flightBookings as never,
    hotelBookings as never,
    intents,
  );
  jest.spyOn(service['logger'], 'error').mockImplementation(() => undefined);
  return { service, flights, hotels, flightBookings, hotelBookings, intents };
}

describe('ProviderHoldsService (ACC-15)', () => {
  it('releases every Pending Payment hold on an airline (any segment) and cancels its PaymentIntent', async () => {
    const a = row();
    const b = row();
    const { service, flights, flightBookings, hotelBookings, intents } = setup([
      a,
      b,
    ]);
    flightBookings.releaseHold
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false); // b was paid meanwhile

    const released = await service.releaseHoldsOf(
      ProviderType.Airline,
      PROVIDER.toHexString(),
    );

    expect(flights.find).toHaveBeenCalledWith(
      { status: BookingStatus.PendingPayment, 'segments.airlineId': PROVIDER },
      { userId: 1 },
    );
    expect(released).toEqual([
      {
        bookingType: 'FLIGHT',
        bookingId: a._id.toHexString(),
        userId: a.userId.toHexString(),
      },
    ]);
    expect(intents.cancelOpenIntentForBooking).toHaveBeenCalledTimes(1);
    expect(intents.cancelOpenIntentForBooking).toHaveBeenCalledWith(
      'FLIGHT',
      a._id.toHexString(),
    );
    expect(hotelBookings.releaseHold).not.toHaveBeenCalled();
  });

  it('releases a hotel own holds through the hotel service only', async () => {
    const h = row();
    const { service, hotels, flightBookings, hotelBookings, intents } = setup(
      [],
      [h],
    );
    await expect(
      service.releaseHoldsOf(ProviderType.Hotel, PROVIDER.toHexString()),
    ).resolves.toHaveLength(1);
    expect(hotels.find).toHaveBeenCalledWith(
      { status: BookingStatus.PendingPayment, hotelId: PROVIDER },
      { userId: 1 },
    );
    expect(hotelBookings.releaseHold).toHaveBeenCalledWith(h._id.toHexString());
    expect(flightBookings.releaseHold).not.toHaveBeenCalled();
    expect(intents.cancelOpenIntentForBooking).toHaveBeenCalledWith(
      'HOTEL',
      h._id.toHexString(),
    );
  });

  it('one failing hold is logged and skipped; the others are still released', async () => {
    const bad = row();
    const good = row();
    const { service, flightBookings } = setup([bad, good]);
    flightBookings.releaseHold
      .mockRejectedValueOnce(new Error('txn aborted'))
      .mockResolvedValueOnce(true);
    const released = await service.releaseHoldsOf(
      ProviderType.Airline,
      PROVIDER.toHexString(),
    );
    expect(released.map((r) => r.bookingId)).toEqual([good._id.toHexString()]);
  });

  it('fails closed on a malformed provider id', async () => {
    await expect(
      setup().service.releaseHoldsOf(ProviderType.Hotel, 'nope'),
    ).rejects.toThrow('Invalid provider id');
  });
});

describe('BookingQueriesService.providersOf (ACC-15)', () => {
  function queries(flight: object | null, hotel: object | null) {
    const model = (doc: object | null) => ({
      findById: jest.fn(() => lean(doc)),
    });
    const flights = model(flight);
    const hotels = model(hotel);
    return {
      service: new BookingQueriesService(
        flights as never,
        hotels as never,
        {} as never,
      ),
      flights,
      hotels,
    };
  }
  const id = new Types.ObjectId().toHexString();

  it('lists the distinct airlines of a flight booking and the hotel of a reservation', async () => {
    const a1 = new Types.ObjectId();
    const a2 = new Types.ObjectId();
    const flight = queries(
      {
        segments: [{ airlineId: a1 }, { airlineId: a2 }, { airlineId: a1 }],
      },
      null,
    );
    await expect(
      flight.service.providersOf('FLIGHT' as never, id),
    ).resolves.toEqual({
      providerType: 'AIRLINE',
      providerIds: [a1.toHexString(), a2.toHexString()],
    });

    const hotelId = new Types.ObjectId();
    const hotel = queries(null, { hotelId });
    await expect(
      hotel.service.providersOf('HOTEL' as never, id),
    ).resolves.toEqual({
      providerType: 'HOTEL',
      providerIds: [hotelId.toHexString()],
    });
  });

  it('is null for a missing booking or a malformed id, without querying', async () => {
    const q = queries(null, null);
    await expect(
      q.service.providersOf('FLIGHT' as never, id),
    ).resolves.toBeNull();
    await expect(
      q.service.providersOf('HOTEL' as never, 'nope'),
    ).resolves.toBeNull();
    expect(q.hotels.findById).not.toHaveBeenCalled();
  });
});
