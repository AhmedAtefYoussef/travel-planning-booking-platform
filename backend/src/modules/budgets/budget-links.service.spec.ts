import { ConfigService } from '@nestjs/config';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import { Role } from '../../common/auth/auth.types';
import {
  BookingStatus,
  BookingType,
  type LinkableBooking,
} from '../../common/contracts';
import {
  CURRENCY_SERVICE,
  LINKABLE_BOOKINGS,
  REFERENCE_SERVICE,
} from '../../common/contracts/tokens';
import { Activity, Itinerary } from '../itineraries';
import { UsersService } from '../users';
import { BudgetsService } from './budgets.service';
import { LinkedBookingType } from './dto/budget.dto';
import { BudgetCategory, BudgetEntry } from './schemas/budget-entry.schema';
import { TransportCost, TransportMode } from './schemas/transport-cost.schema';

/** A Mongoose query stand-in: `.lean().exec()` and `.exec()` both resolve to `value`. */
const q = <T>(value: T) => ({
  lean: () => ({ exec: () => Promise.resolve(value) }),
  exec: () => Promise.resolve(value),
});

/** ITN-27 rules, without a database: who may link what, the budget row it becomes, and read-only amounts. */
describe('BudgetsService linked bookings (ITN-27)', () => {
  const owner = { id: new Types.ObjectId().toHexString(), role: Role.User };
  const stranger = { id: new Types.ObjectId().toHexString(), role: Role.User };
  const day = new Types.ObjectId();
  const itinerary = {
    _id: new Types.ObjectId(),
    ownerId: new Types.ObjectId(owner.id),
    days: [{ _id: day, order: 1, cityId: 'cairo' }],
  };
  const id = itinerary._id.toHexString();
  const flight: LinkableBooking = {
    type: BookingType.Flight,
    id: new Types.ObjectId().toHexString(),
    status: BookingStatus.Confirmed,
    reference: 'FLT-ABC123',
    totalMinor: 450000,
    currency: 'EGP',
    fromAirport: 'CAI',
    toAirport: 'CDG',
  };
  const hotel: LinkableBooking = {
    type: BookingType.Hotel,
    id: new Types.ObjectId().toHexString(),
    status: BookingStatus.Completed,
    reference: 'HTL-XYZ789',
    totalMinor: 90000,
    currency: 'EGP',
    hotelName: 'Nile Hotel',
    checkIn: '2027-03-01',
    checkOut: '2027-03-04',
    nights: 3,
  };
  const created = <T extends object>(doc: T) =>
    Promise.resolve({ _id: new Types.ObjectId(), ...doc });
  const entries = {
    create: jest.fn(created),
    exists: jest.fn(() => q<{ _id: Types.ObjectId } | null>(null)),
    findById: jest.fn(),
    findOneAndUpdate: jest.fn(),
  };
  const transports = {
    create: jest.fn(created),
    exists: jest.fn(() => q<{ _id: Types.ObjectId } | null>(null)),
    findById: jest.fn(),
    findOneAndUpdate: jest.fn(),
  };
  const itineraries = {
    findById: jest.fn(() => q<typeof itinerary | null>(itinerary)),
    updateOne: jest.fn(() => q({ modifiedCount: 1 })),
  };
  const bookings = {
    findOwned: jest.fn(
      (userId: string, type: BookingType, bookingId: string) => {
        const booking = [flight, hotel].find(
          (b) => b.type === type && b.id === bookingId,
        );
        return Promise.resolve(userId === owner.id ? (booking ?? null) : null);
      },
    ),
  };
  const reference = {
    getAirport: jest.fn((code: string) =>
      Promise.resolve(
        ({ CAI: 'cairo', CDG: 'paris' } as Record<string, string>)[code]
          ? {
              iataCode: code,
              cityId: code === 'CAI' ? 'cairo' : 'paris',
            }
          : null,
      ),
    ),
  };
  let service: BudgetsService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        BudgetsService,
        { provide: getModelToken(BudgetEntry.name), useValue: entries },
        { provide: getModelToken(TransportCost.name), useValue: transports },
        { provide: getModelToken(Itinerary.name), useValue: itineraries },
        { provide: getModelToken(Activity.name), useValue: {} },
        { provide: CURRENCY_SERVICE, useValue: {} },
        { provide: REFERENCE_SERVICE, useValue: reference },
        { provide: LINKABLE_BOOKINGS, useValue: bookings },
        { provide: ConfigService, useValue: {} },
        { provide: UsersService, useValue: {} },
      ],
    }).compile();
    service = moduleRef.get(BudgetsService);
  });

  beforeEach(() => jest.clearAllMocks());

  const link = (
    type: LinkedBookingType,
    bookingId: string,
    user = owner,
    dayId = day.toHexString(),
  ) => service.linkBooking(user, id, { type, bookingId, dayId });

  it('turns a flight booking into a FLIGHT transport cost between the outbound airports’ cities', async () => {
    const res = await link(LinkedBookingType.Flight, flight.id);
    expect(res).toMatchObject({
      type: 'FLIGHT',
      bookingId: flight.id,
      budgetEntry: null,
      transportCost: {
        dayId: day.toHexString(),
        mode: TransportMode.Flight,
        fromCityId: 'cairo',
        toCityId: 'paris',
        amountMinor: 450000,
        currency: 'EGP',
        bookingId: flight.id,
      },
    });
    expect(bookings.findOwned).toHaveBeenCalledWith(
      owner.id,
      BookingType.Flight,
      flight.id,
    );
  });

  it('turns a hotel reservation into an ACCOMMODATION entry with the stay as its note', async () => {
    const res = await link(LinkedBookingType.Hotel, hotel.id);
    expect(res).toMatchObject({
      type: 'HOTEL',
      transportCost: null,
      budgetEntry: {
        category: BudgetCategory.Accommodation,
        amountMinor: 90000,
        currency: 'EGP',
        note: 'Nile Hotel, 3 nights (2027-03-01 to 2027-03-04)',
        bookingId: hotel.id,
      },
    });
    expect(transports.create).not.toHaveBeenCalled();
  });

  it('bumps the itinerary updatedAt when a booking is linked (ITN-03)', async () => {
    await link(LinkedBookingType.Hotel, hotel.id);
    expect(itineraries.updateOne).toHaveBeenCalledTimes(1);
  });

  it('answers 404 for a stranger’s itinerary and for a booking that is not the caller’s', async () => {
    await expect(
      link(LinkedBookingType.Hotel, hotel.id, stranger),
    ).rejects.toMatchObject({ status: 404 });
    bookings.findOwned.mockResolvedValueOnce(null);
    await expect(link(LinkedBookingType.Hotel, hotel.id)).rejects.toMatchObject(
      { status: 404, response: { message: 'Booking not found' } },
    );
    // The type picks the collection: a hotel id sent as a flight is not found either.
    await expect(
      link(LinkedBookingType.Flight, hotel.id),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('rejects a day of another itinerary with a field error', async () => {
    await expect(
      link(
        LinkedBookingType.Hotel,
        hotel.id,
        owner,
        new Types.ObjectId().toHexString(),
      ),
    ).rejects.toMatchObject({
      status: 400,
      response: { fieldErrors: [{ field: 'dayId' }] },
    });
  });

  it('links only Confirmed or Completed bookings (409 BOOKING_NOT_CONFIRMED)', async () => {
    for (const status of [
      BookingStatus.PendingPayment,
      BookingStatus.Cancelled,
      BookingStatus.Expired,
    ]) {
      bookings.findOwned.mockResolvedValueOnce({ ...hotel, status });
      await expect(
        link(LinkedBookingType.Hotel, hotel.id),
      ).rejects.toMatchObject({
        status: 409,
        response: { code: 'BOOKING_NOT_CONFIRMED' },
      });
    }
    expect(entries.create).not.toHaveBeenCalled();
  });

  it('links a booking to an itinerary once (409 BOOKING_ALREADY_LINKED), also when two requests race', async () => {
    transports.exists.mockReturnValueOnce(q({ _id: new Types.ObjectId() }));
    await expect(
      link(LinkedBookingType.Flight, flight.id),
    ).rejects.toMatchObject({
      status: 409,
      response: { code: 'BOOKING_ALREADY_LINKED' },
    });
    entries.create.mockRejectedValueOnce(
      Object.assign(new Error('E11000'), { code: 11000 }),
    );
    await expect(link(LinkedBookingType.Hotel, hotel.id)).rejects.toMatchObject(
      { status: 409, response: { code: 'BOOKING_ALREADY_LINKED' } },
    );
  });

  it('answers 409 when the booking’s airports are not in the reference data', async () => {
    bookings.findOwned.mockResolvedValueOnce({ ...flight, toAirport: 'XXX' });
    await expect(
      link(LinkedBookingType.Flight, flight.id),
    ).rejects.toMatchObject({ status: 409 });
    expect(transports.create).not.toHaveBeenCalled();
  });

  it('keeps a linked row’s amount and currency read-only, but lets the note or day change', async () => {
    const linkedEntry = {
      _id: new Types.ObjectId(),
      itineraryId: itinerary._id,
      dayId: day,
      category: BudgetCategory.Accommodation,
      amountMinor: 90000,
      currency: 'EGP',
      note: 'Nile Hotel',
      bookingId: new Types.ObjectId(hotel.id),
    };
    entries.findById.mockReturnValue(q(linkedEntry));
    for (const dto of [{ amountMinor: 1 }, { currency: 'USD' }]) {
      await expect(
        service.updateEntry(owner, linkedEntry._id.toHexString(), dto),
      ).rejects.toMatchObject({
        status: 409,
        response: { code: 'LINKED_BOOKING_READ_ONLY' },
      });
    }
    entries.findOneAndUpdate.mockReturnValueOnce(
      q({ ...linkedEntry, note: 'Corner room' }),
    );
    await expect(
      service.updateEntry(owner, linkedEntry._id.toHexString(), {
        note: 'Corner room',
      }),
    ).resolves.toMatchObject({ note: 'Corner room', bookingId: hotel.id });

    const linkedCost = {
      _id: new Types.ObjectId(),
      itineraryId: itinerary._id,
      dayId: day,
      mode: TransportMode.Flight,
      fromCityId: 'cairo',
      toCityId: 'paris',
      amountMinor: 450000,
      currency: 'EGP',
      bookingId: new Types.ObjectId(flight.id),
    };
    transports.findById.mockReturnValue(q(linkedCost));
    await expect(
      service.updateTransport(owner, linkedCost._id.toHexString(), {
        amountMinor: 5,
      }),
    ).rejects.toMatchObject({
      status: 409,
      response: { code: 'LINKED_BOOKING_READ_ONLY' },
    });
  });
});
