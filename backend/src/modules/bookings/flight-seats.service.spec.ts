import { Types } from 'mongoose';
import { Role } from '../../common/auth/auth.types';
import { BookingStatus } from '../../common/contracts';
import { FlightSeatsService } from './flight-seats.service';
import { PassengerType } from './schemas/flight-booking.schema';

const NOW = new Date('2027-11-01T08:00:00Z');
const USER = new Types.ObjectId();
const FLIGHT = new Types.ObjectId();
const CABIN = new Types.ObjectId();
const ID = new Types.ObjectId().toHexString();

type Row = {
  bookingId: Types.ObjectId;
  flightId: Types.ObjectId;
  cabinId: Types.ObjectId;
  passengerIndex: number;
  seat: string;
};

/** An in-memory stand-in for the two collections; enforces the unique seat index like MongoDB. */
function setup(overrides: Record<string, unknown> = {}) {
  const booking = {
    _id: new Types.ObjectId(),
    userId: USER,
    status: BookingStatus.Confirmed,
    holdExpiresAt: new Date('2027-10-01T00:00:00Z'),
    segments: [
      {
        flightId: FLIGHT,
        cabinId: CABIN,
        cabinClass: 'ECONOMY',
        departureUtc: new Date('2027-12-01T10:00:00Z'),
      },
    ],
    passengers: [{ type: PassengerType.Adult }, { type: PassengerType.Infant }],
    ...overrides,
  };
  const others = new Map<string, typeof booking>();
  let rows: Row[] = [];
  const lean = <T>(v: T) => ({
    lean: () => ({ exec: () => Promise.resolve(v) }),
    select: () => ({ lean: () => ({ exec: () => Promise.resolve(v) }) }),
  });
  const bookings = {
    findById: jest.fn(() => lean(booking)),
    find: jest.fn((q: { _id: { $in: string[] } }) =>
      lean(
        q._id.$in
          .map((id) =>
            id === booking._id.toHexString() ? booking : others.get(id),
          )
          .filter(Boolean),
      ),
    ),
  };
  const seats = {
    find: jest.fn(() => lean([...rows])),
    deleteMany: jest.fn((q: { bookingId: { $in: string[] } }) => {
      rows = rows.filter(
        (r) => !q.bookingId.$in.includes(r.bookingId.toHexString()),
      );
      return { exec: () => Promise.resolve() };
    }),
    findOneAndUpdate: jest.fn(
      (
        f: { bookingId: Types.ObjectId; passengerIndex: number },
        u: { $set: { cabinId: Types.ObjectId; seat: string } },
      ) => ({
        exec: () => {
          if (
            rows.some(
              (r) =>
                r.seat === u.$set.seat &&
                !(
                  r.bookingId.equals(f.bookingId) &&
                  r.passengerIndex === f.passengerIndex
                ),
            )
          ) {
            return Promise.reject(
              Object.assign(new Error('dup'), { code: 11000 }),
            );
          }
          rows = rows.filter(
            (r) =>
              !(
                r.bookingId.equals(f.bookingId) &&
                r.passengerIndex === f.passengerIndex
              ),
          );
          rows.push({
            bookingId: f.bookingId,
            flightId: FLIGHT,
            cabinId: u.$set.cabinId,
            passengerIndex: f.passengerIndex,
            seat: u.$set.seat,
          });
          return Promise.resolve(null);
        },
      }),
    ),
  };
  const inventory = {
    getBookableCabin: jest.fn().mockResolvedValue({ totalSeats: 12 }),
  };
  const service = new FlightSeatsService(
    bookings as never,
    seats as never,
    inventory as never,
  );
  const user = { id: USER.toHexString(), role: Role.User };
  return {
    service,
    booking,
    others,
    user,
    getRows: () => rows,
    addRow: (r: Row) => rows.push(r),
  };
}
const dto = (seat: string, passengerIndex = 0) => ({
  segmentIndex: 0,
  passengerIndex,
  seat,
});

describe('FlightSeatsService (FLT-28)', () => {
  it('assigns a seat, shows it as mine and removes it from the free seats', async () => {
    const { service, user } = setup();
    const map = await service.select(
      user,
      new Types.ObjectId().toHexString(),
      dto('2B'),
      NOW,
    );
    expect(map.mine).toEqual([{ passengerIndex: 0, seat: '2B' }]);
    expect(map.available).not.toContain('2B');
    expect(map.totalSeats).toBe(12);
  });

  it('changing the seat frees the old one', async () => {
    const { service, user, getRows } = setup();
    await service.select(user, ID, dto('1A'), NOW);
    await service.select(user, ID, dto('1B'), NOW);
    expect(getRows().map((r) => r.seat)).toEqual(['1B']);
  });

  it('refuses a seat held by another active booking with 409 SEAT_TAKEN', async () => {
    const { service, user, others, addRow } = setup();
    const other = {
      _id: new Types.ObjectId(),
      status: BookingStatus.Confirmed,
      holdExpiresAt: NOW,
    } as never;
    others.set((other as { _id: Types.ObjectId })._id.toHexString(), other);
    addRow({
      bookingId: (other as { _id: Types.ObjectId })._id,
      flightId: FLIGHT,
      cabinId: CABIN,
      passengerIndex: 0,
      seat: '1C',
    });
    await expect(
      service.select(user, ID, dto('1C'), NOW),
    ).rejects.toMatchObject({ status: 409, code: 'SEAT_TAKEN' });
  });

  it('frees a seat whose booking expired or was cancelled', async () => {
    const { service, user, addRow } = setup();
    addRow({
      bookingId: new Types.ObjectId(),
      flightId: FLIGHT,
      cabinId: CABIN,
      passengerIndex: 0,
      seat: '1C',
    });
    const map = await service.select(user, ID, dto('1C'), NOW);
    expect(map.mine).toEqual([{ passengerIndex: 0, seat: '1C' }]);
  });

  it.each([
    ['a seat outside the cabin', dto('9A'), 400],
    ['a passenger that does not exist', dto('1A', 5), 400],
    ['an infant', dto('1A', 1), 409],
  ])('rejects %s', async (_n, body, status) => {
    const { service, user } = setup();
    await expect(service.select(user, ID, body, NOW)).rejects.toMatchObject({
      status,
    });
  });

  it('refuses seats of a cancelled booking, an expired hold or a departed flight', async () => {
    for (const over of [
      { status: BookingStatus.Cancelled },
      {
        status: BookingStatus.PendingPayment,
        holdExpiresAt: new Date('2027-10-31T00:00:00Z'),
      },
    ]) {
      const { service, user } = setup(over);
      await expect(
        service.select(user, ID, dto('1A'), NOW),
      ).rejects.toMatchObject({ status: 409 });
    }
    const { service, user } = setup();
    await expect(
      service.select(user, ID, dto('1A'), new Date('2028-01-01T00:00:00Z')),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('gives another account the same 404 as an unknown booking', async () => {
    const { service } = setup();
    const stranger = {
      id: new Types.ObjectId().toHexString(),
      role: Role.User,
    };
    await expect(service.seatMap(stranger, ID, 0, NOW)).rejects.toMatchObject({
      status: 404,
    });
  });
});
