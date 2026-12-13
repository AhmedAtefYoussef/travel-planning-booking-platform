import { HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import { Role } from '../../common/auth/auth.types';
import {
  CURRENCY_SERVICE,
  LINKABLE_BOOKINGS,
  REFERENCE_SERVICE,
} from '../../common/contracts/tokens';
import { AppException } from '../../common/errors/app.exception';
import { Activity, Itinerary, ItineraryVisibility } from '../itineraries';
import { UsersService } from '../users';
import { BudgetsService } from './budgets.service';
import { BudgetCategory, BudgetEntry } from './schemas/budget-entry.schema';
import { TransportCost, TransportMode } from './schemas/transport-cost.schema';

/** A Mongoose query stand-in: `.lean().exec()` and `.exec()` both resolve to `value`. */
const q = <T>(value: T) => ({
  lean: () => ({ exec: () => Promise.resolve(value) }),
  exec: () => Promise.resolve(value),
});

const statusOf = async (p: Promise<unknown>) =>
  ((await p.catch((e: unknown) => e)) as AppException).getStatus();

/** ITN-14 / ITN-18 rules, without a database: budget entries, ownership and the converted totals. */
describe('BudgetsService budget entries and summary (ITN-14, ITN-18)', () => {
  const owner = { id: new Types.ObjectId().toHexString(), role: Role.User };
  const stranger = { id: new Types.ObjectId().toHexString(), role: Role.User };
  const day1 = new Types.ObjectId();
  const day2 = new Types.ObjectId();
  const itinerary = {
    _id: new Types.ObjectId(),
    ownerId: new Types.ObjectId(owner.id),
    startDate: '2026-12-01',
    visibility: ItineraryVisibility.Private,
    isHidden: false,
    days: [
      { _id: day2, order: 2, cityId: 'paris' },
      { _id: day1, order: 1, cityId: 'cairo' },
    ],
  };
  const entry = {
    _id: new Types.ObjectId(),
    itineraryId: itinerary._id,
    dayId: day1,
    category: BudgetCategory.Food,
    amountMinor: 500,
    currency: 'EGP',
    note: '',
  };

  const entries = {
    create: jest.fn((doc: object) =>
      Promise.resolve({ _id: entry._id, ...doc }),
    ),
    findById: jest.fn(() => q<typeof entry | null>(entry)),
    findOneAndUpdate: jest.fn((_f: object, update: { $set: object }) =>
      q<typeof entry | null>({ ...entry, ...update.$set }),
    ),
    deleteOne: jest.fn(() => q({ deletedCount: 1 })),
    find: jest.fn(() => q<unknown[]>([])),
    countDocuments: jest.fn(() => q(0)),
  };
  const transports = {
    find: jest.fn(() => q<unknown[]>([])),
    countDocuments: jest.fn(() => q(0)),
  };
  const activities = { find: jest.fn(() => q<unknown[]>([])) };
  const itineraries = {
    findById: jest.fn(() => q<typeof itinerary | null>(itinerary)),
    updateOne: jest.fn(() => q({ modifiedCount: 1 })),
  };
  const currency = {
    supportedCurrencies: jest.fn(() => Promise.resolve(['EGP', 'EUR', 'USD'])),
    convert: jest.fn((amountMinor: number, from: string) =>
      Promise.resolve({
        amountMinor: amountMinor * 50,
        rate: 50,
        rateDate: from === 'USD' ? '2026-11-17' : '2026-11-18',
      }),
    ),
  };
  const config = { get: jest.fn(() => 'EGP') };
  const users = {
    findProfile: jest.fn(() =>
      Promise.resolve<{ preferredCurrency?: string } | null>({}),
    ),
    deactivatedIds: jest.fn(() => Promise.resolve<string[]>([])),
  };
  let service: BudgetsService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        BudgetsService,
        { provide: getModelToken(BudgetEntry.name), useValue: entries },
        { provide: getModelToken(TransportCost.name), useValue: transports },
        { provide: getModelToken(Itinerary.name), useValue: itineraries },
        { provide: getModelToken(Activity.name), useValue: activities },
        { provide: CURRENCY_SERVICE, useValue: currency },
        { provide: REFERENCE_SERVICE, useValue: {} },
        { provide: LINKABLE_BOOKINGS, useValue: {} },
        { provide: ConfigService, useValue: config },
        { provide: UsersService, useValue: users },
      ],
    }).compile();
    service = moduleRef.get(BudgetsService);
  });

  beforeEach(() => jest.clearAllMocks());

  it('adds an entry for the owner on a day of the itinerary', async () => {
    const res = await service.addEntry(
      owner,
      itinerary._id.toHexString(),
      day1.toHexString(),
      { category: BudgetCategory.Food, amountMinor: 500, currency: 'EGP' },
    );
    expect(res).toMatchObject({
      category: 'FOOD',
      amountMinor: 500,
      currency: 'EGP',
      note: '',
      dayId: day1.toHexString(),
    });
  });

  it('answers 404 for a stranger or a day of another itinerary, 400 for an unsupported currency', async () => {
    const add = (who = owner, dayId = day1.toHexString(), cur = 'EGP') =>
      service.addEntry(who, itinerary._id.toHexString(), dayId, {
        category: BudgetCategory.Food,
        amountMinor: 1,
        currency: cur,
      });
    expect(await statusOf(add(stranger))).toBe(HttpStatus.NOT_FOUND);
    expect(await statusOf(add(owner, new Types.ObjectId().toHexString()))).toBe(
      HttpStatus.NOT_FOUND,
    );
    expect(await statusOf(add(owner, day1.toHexString(), 'XXX'))).toBe(
      HttpStatus.BAD_REQUEST,
    );
    expect(entries.create).not.toHaveBeenCalled();
  });

  it('updates only the fields sent, each copied on its own (no raw body in $set)', async () => {
    await service.updateEntry(owner, entry._id.toHexString(), {
      amountMinor: 900,
      note: 'dinner',
      extra: { $where: '1' },
    } as never);
    const set = entries.findOneAndUpdate.mock.calls[0][1].$set as Record<
      string,
      unknown
    >;
    expect(set).toEqual({ amountMinor: 900, note: 'dinner' });

    entries.findOneAndUpdate.mockClear();
    await service.updateEntry(owner, entry._id.toHexString(), {
      category: BudgetCategory.Accommodation,
      currency: 'EUR',
    });
    expect(entries.findOneAndUpdate.mock.calls[0][1].$set).toEqual({
      category: 'ACCOMMODATION',
      currency: 'EUR',
    });
  });

  it("answers 404 for an unknown entry, a stranger's entry, and an entry deleted meanwhile", async () => {
    entries.findById.mockReturnValueOnce(q(null));
    expect(
      await statusOf(service.updateEntry(owner, entry._id.toHexString(), {})),
    ).toBe(HttpStatus.NOT_FOUND);
    expect(
      await statusOf(service.removeEntry(stranger, entry._id.toHexString())),
    ).toBe(HttpStatus.NOT_FOUND);
    entries.findOneAndUpdate.mockReturnValueOnce(q(null));
    expect(
      await statusOf(
        service.updateEntry(owner, entry._id.toHexString(), { note: 'x' }),
      ),
    ).toBe(HttpStatus.NOT_FOUND);
    expect(entries.deleteOne).not.toHaveBeenCalled();
  });

  it('deletes the owner’s entry', async () => {
    await service.removeEntry(owner, entry._id.toHexString());
    expect(entries.deleteOne).toHaveBeenCalledWith({ _id: entry._id });
  });

  it('bumps the itinerary updatedAt when an entry is added, edited or deleted (ITN-03)', async () => {
    await service.addEntry(
      owner,
      itinerary._id.toHexString(),
      day1.toHexString(),
      { category: BudgetCategory.Food, amountMinor: 500, currency: 'EGP' },
    );
    expect(itineraries.updateOne).toHaveBeenLastCalledWith(
      { _id: itinerary._id },
      { $set: { updatedAt: expect.any(Date) as Date } },
      { timestamps: false },
    );
    itineraries.updateOne.mockClear();
    await service.updateEntry(owner, entry._id.toHexString(), { note: 'x' });
    expect(itineraries.updateOne).toHaveBeenCalledTimes(1);
    itineraries.updateOne.mockClear();
    await service.removeEntry(owner, entry._id.toHexString());
    expect(itineraries.updateOne).toHaveBeenCalledTimes(1);
  });

  it('does not bump the itinerary when the edit is refused (ITN-03)', async () => {
    await expect(
      service.removeEntry(stranger, entry._id.toHexString()),
    ).rejects.toMatchObject({ status: 404 });
    expect(itineraries.updateOne).not.toHaveBeenCalled();
  });

  it('totals by category and day in the platform currency, converting other currencies once per group', async () => {
    entries.find.mockReturnValueOnce(
      q([
        entry,
        { ...entry, _id: new Types.ObjectId(), amountMinor: 100 },
        {
          ...entry,
          _id: new Types.ObjectId(),
          dayId: day2,
          category: BudgetCategory.Accommodation,
          amountMinor: 10,
          currency: 'EUR',
        },
        // A day no longer in the itinerary is ignored.
        { ...entry, _id: new Types.ObjectId(), dayId: new Types.ObjectId() },
      ]),
    );
    activities.find.mockReturnValueOnce(
      q([{ dayId: day1, costMinor: 300, currency: undefined }]),
    );
    transports.find.mockReturnValueOnce(
      q([
        {
          dayId: day2,
          mode: TransportMode.Train,
          amountMinor: 200,
          currency: 'EGP',
        },
      ]),
    );
    const res = await service.summary(owner, itinerary._id.toHexString());
    expect(res.currency).toBe('EGP');
    expect(res.byDay.map((d) => d.order)).toEqual([1, 2]);
    expect(res.byDay[0]).toMatchObject({
      date: '2026-12-01',
      totalMinor: 900,
    });
    expect(res.byDay[0].byCategory).toMatchObject({
      FOOD: 600,
      ACTIVITIES: 300,
    });
    expect(res.byDay[1].byCategory).toMatchObject({
      ACCOMMODATION: 500,
      INTERCITY_TRANSPORT: 200,
    });
    expect(res.totalMinor).toBe(1600);
    expect(currency.convert).toHaveBeenCalledTimes(1);
    expect(currency.convert).toHaveBeenCalledWith(10, 'EUR', 'EGP');
  });

  it('groups the converted day totals by consecutive city (ITN-09) without extra conversions', async () => {
    const day3 = new Types.ObjectId();
    itineraries.findById.mockReturnValueOnce(
      q({
        ...itinerary,
        days: [...itinerary.days, { _id: day3, order: 3, cityId: 'paris' }],
      }),
    );
    entries.find.mockReturnValueOnce(
      q([
        entry,
        { ...entry, _id: new Types.ObjectId(), dayId: day2, amountMinor: 10 },
        {
          ...entry,
          _id: new Types.ObjectId(),
          dayId: day3,
          category: BudgetCategory.Accommodation,
          amountMinor: 7,
          currency: 'EUR',
        },
      ]),
    );
    const res = await service.summary(owner, itinerary._id.toHexString());
    expect(res.byCityGroup).toHaveLength(2);
    expect(res.byCityGroup[0]).toMatchObject({
      cityId: 'cairo',
      fromDay: 1,
      toDay: 1,
      dayCount: 1,
      fromDate: '2026-12-01',
      toDate: '2026-12-01',
      totalMinor: 500,
    });
    expect(res.byCityGroup[1]).toMatchObject({
      cityId: 'paris',
      fromDay: 2,
      toDay: 3,
      dayCount: 2,
      fromDate: '2026-12-02',
      toDate: '2026-12-03',
      totalMinor: 10 + 350,
    });
    expect(res.byCityGroup[1].byCategory).toMatchObject({
      FOOD: 10,
      ACCOMMODATION: 350,
    });
    expect(res.byCityGroup.reduce((sum, g) => sum + g.totalMinor, 0)).toBe(
      res.totalMinor,
    );
    expect(currency.convert).toHaveBeenCalledTimes(1);
  });

  it('lists entries and transport costs one page of 10 at a time, with the summary’s read access (ITN-14, ITN-16)', async () => {
    const page = (rows: unknown[]) => ({
      sort: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      lean: () => ({ exec: () => Promise.resolve(rows) }),
    });
    const id = itinerary._id.toHexString();
    const cost = {
      _id: new Types.ObjectId(),
      itineraryId: itinerary._id,
      dayId: day1,
      mode: TransportMode.Train,
      fromCityId: 'cairo',
      toCityId: 'paris',
      amountMinor: 200,
      currency: 'EGP',
    };

    const entryQuery = page([entry]);
    entries.find.mockReturnValueOnce(entryQuery as never);
    entries.countDocuments.mockReturnValueOnce(q(11));
    const entriesPage = await service.listEntries(owner, id, 2);
    expect(entriesPage).toMatchObject({ page: 2, limit: 10, total: 11 });
    expect(entriesPage.totalPages).toBe(2);
    expect(entriesPage.items[0]).toEqual({
      id: entry._id.toHexString(),
      itineraryId: id,
      dayId: day1.toHexString(),
      category: 'FOOD',
      amountMinor: 500,
      currency: 'EGP',
      note: '',
      // A row typed in by hand is not linked to a booking (ITN-27).
      bookingId: null,
    });
    expect(entryQuery.skip).toHaveBeenCalledWith(10);
    expect(entryQuery.limit).toHaveBeenCalledWith(10);

    transports.find.mockReturnValueOnce(page([cost]) as never);
    transports.countDocuments.mockReturnValueOnce(q(1));
    const costs = await service.listTransports(owner, id, 1);
    expect(costs.items[0]).toMatchObject({
      id: cost._id.toHexString(),
      mode: 'TRAIN',
      fromCityId: 'cairo',
      toCityId: 'paris',
      amountMinor: 200,
    });

    // A stranger gets 404 on a private itinerary; on a public one the list is readable.
    expect(await statusOf(service.listEntries(stranger, id, 1))).toBe(
      HttpStatus.NOT_FOUND,
    );
    expect(await statusOf(service.listTransports(stranger, id, 1))).toBe(
      HttpStatus.NOT_FOUND,
    );
    itineraries.findById.mockReturnValueOnce(
      q({ ...itinerary, visibility: ItineraryVisibility.Public }),
    );
    entries.find.mockReturnValueOnce(page([]) as never);
    await expect(service.listEntries(stranger, id, 1)).resolves.toMatchObject({
      items: [],
      total: 0,
    });
    itineraries.findById.mockReturnValueOnce(q(null));
    expect(await statusOf(service.listTransports(owner, id, 1))).toBe(
      HttpStatus.NOT_FOUND,
    );
  });

  it('shows a public itinerary’s summary to anyone, but a private or hidden one only to its owner', async () => {
    expect(
      await statusOf(service.summary(stranger, itinerary._id.toHexString())),
    ).toBe(HttpStatus.NOT_FOUND);
    itineraries.findById.mockReturnValueOnce(
      q({ ...itinerary, visibility: ItineraryVisibility.Public }),
    );
    await expect(
      service.summary(stranger, itinerary._id.toHexString()),
    ).resolves.toMatchObject({ totalMinor: 0 });
    itineraries.findById.mockReturnValueOnce(
      q({
        ...itinerary,
        visibility: ItineraryVisibility.Public,
        isHidden: true,
      }),
    );
    expect(
      await statusOf(service.summary(stranger, itinerary._id.toHexString())),
    ).toBe(HttpStatus.NOT_FOUND);
    itineraries.findById.mockReturnValueOnce(q(null));
    expect(
      await statusOf(service.summary(owner, itinerary._id.toHexString())),
    ).toBe(HttpStatus.NOT_FOUND);
  });

  it('ITN-21 lets a guest (no user) read a public itinerary’s summary, in the platform currency, and nothing else', async () => {
    const id = itinerary._id.toHexString();
    // Private: 404.
    expect(await statusOf(service.summary(null, id))).toBe(
      HttpStatus.NOT_FOUND,
    );
    // Public and visible: allowed, platform currency, no profile lookup.
    users.findProfile.mockClear();
    itineraries.findById.mockReturnValueOnce(
      q({ ...itinerary, visibility: ItineraryVisibility.Public }),
    );
    await expect(service.summary(null, id)).resolves.toMatchObject({
      currency: 'EGP',
      totalMinor: 0,
    });
    expect(users.findProfile).not.toHaveBeenCalled();
    // Hidden by an admin: 404.
    itineraries.findById.mockReturnValueOnce(
      q({
        ...itinerary,
        visibility: ItineraryVisibility.Public,
        isHidden: true,
      }),
    );
    expect(await statusOf(service.summary(null, id))).toBe(
      HttpStatus.NOT_FOUND,
    );
    // Owner deactivated: 404.
    itineraries.findById.mockReturnValueOnce(
      q({ ...itinerary, visibility: ItineraryVisibility.Public }),
    );
    users.deactivatedIds.mockResolvedValueOnce([
      itinerary.ownerId.toHexString(),
    ]);
    expect(await statusOf(service.summary(null, id))).toBe(
      HttpStatus.NOT_FOUND,
    );
  });

  it('ITN-18 converts to ?currency=, else the preferred currency, else the platform currency, and lists the rates used', async () => {
    const id = itinerary._id.toHexString();
    // No converting needed: no rate date.
    await expect(service.summary(owner, id)).resolves.toMatchObject({
      currency: 'EGP',
      rateDate: null,
      rates: [],
    });

    users.findProfile.mockResolvedValueOnce({ preferredCurrency: 'EUR' });
    entries.find.mockReturnValueOnce(q([entry]));
    const preferred = await service.summary(owner, id);
    expect(preferred.currency).toBe('EUR');
    expect(currency.convert).toHaveBeenCalledWith(500, 'EGP', 'EUR');

    currency.convert.mockClear();
    entries.find.mockReturnValueOnce(
      q([entry, { ...entry, _id: new Types.ObjectId(), currency: 'USD' }]),
    );
    const chosen = await service.summary(owner, id, 'EUR');
    expect(users.findProfile).toHaveBeenCalledTimes(2);
    expect(chosen.rates.map((r) => r.from)).toEqual(['EGP', 'USD']);
    expect(chosen.rateDate).toBe('2026-11-17');
    expect(chosen.totalMinor).toBe(50_000);

    users.findProfile.mockResolvedValueOnce(null);
    await expect(service.summary(owner, id)).resolves.toMatchObject({
      currency: 'EGP',
    });
    expect(await statusOf(service.summary(owner, id, 'XXX'))).toBe(
      HttpStatus.BAD_REQUEST,
    );
  });
});
