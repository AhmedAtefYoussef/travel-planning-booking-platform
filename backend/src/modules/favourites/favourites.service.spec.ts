import { HttpStatus } from '@nestjs/common';
import { Types, type Model } from 'mongoose';
import { Role, type AuthUser } from '../../common/auth/auth.types';
import type { ReferenceService } from '../../common/contracts';
import { AppException } from '../../common/errors/app.exception';
import type { Hotel } from '../hotels';
import type { Itinerary } from '../itineraries';
import type { UsersService } from '../users';
import { FavouritesService } from './favourites.service';
import { FavouriteType, type Favourite } from './schemas/favourite.schema';

const oid = () => new Types.ObjectId();

/** A query whose lean().exec() (or exec()) resolves to `value`. */
function query<T>(value: T) {
  const q = {
    lean: jest.fn(),
    sort: jest.fn(),
    skip: jest.fn(),
    limit: jest.fn(),
    exec: jest.fn().mockResolvedValue(value),
  };
  q.lean.mockReturnValue(q);
  q.sort.mockReturnValue(q);
  q.skip.mockReturnValue(q);
  q.limit.mockReturnValue(q);
  return q;
}

function setup(deactivated: string[] = []) {
  const favourites = {
    findOne: jest.fn(),
    create: jest.fn().mockResolvedValue({}),
    deleteOne: jest.fn().mockReturnValue(query({ deletedCount: 1 })),
    find: jest.fn(),
    countDocuments: jest.fn(),
  };
  const hotels = { exists: jest.fn(), find: jest.fn() };
  const itineraries = { exists: jest.fn(), find: jest.fn() };
  const users = { deactivatedIds: jest.fn().mockResolvedValue(deactivated) };
  const reference = {
    getCities: jest
      .fn()
      .mockResolvedValue([{ cityId: '1', name: 'Cairo', countryCode: 'EG' }]),
  };
  const service = new FavouritesService(
    favourites as unknown as Model<Favourite>,
    hotels as unknown as Model<Hotel>,
    itineraries as unknown as Model<Itinerary>,
    users as unknown as UsersService,
    reference as unknown as ReferenceService,
  );
  return { service, favourites, hotels, itineraries, users, reference };
}

const user: AuthUser = { id: oid().toHexString(), role: Role.User };

const entry = (type: FavouriteType, targetId = oid()) => ({
  _id: oid(),
  userId: new Types.ObjectId(user.id),
  type,
  targetId,
  createdAt: new Date('2026-12-11T10:00:00Z'),
  updatedAt: new Date('2026-12-11T10:00:00Z'),
});

describe('FavouritesService (BON-02)', () => {
  it('BON-02 refuses an item that cannot be saved with a 404, writing nothing', async () => {
    const { service, hotels, itineraries, favourites } = setup();
    hotels.exists.mockReturnValue(query(null));
    itineraries.exists.mockReturnValue(query(null));

    for (const type of [FavouriteType.Hotel, FavouriteType.Itinerary]) {
      const err = await service
        .save(user, type, oid().toHexString())
        .catch((e: unknown) => e);
      expect(err).toBeInstanceOf(AppException);
      expect((err as AppException).getStatus()).toBe(HttpStatus.NOT_FOUND);
    }
    expect(favourites.create).not.toHaveBeenCalled();
  });

  it('BON-02 only offers active hotels and public, visible itineraries of active authors', async () => {
    const author = oid().toHexString();
    const { service, hotels, itineraries } = setup([author]);
    hotels.exists.mockReturnValue(query(null));
    itineraries.exists.mockReturnValue(query(null));

    await service
      .save(user, FavouriteType.Hotel, oid().toHexString())
      .catch(() => undefined);
    expect(hotels.exists).toHaveBeenCalledWith(
      expect.objectContaining({ isActive: true }),
    );

    await service
      .save(user, FavouriteType.Itinerary, oid().toHexString())
      .catch(() => undefined);
    const filter = itineraries.exists.mock.calls[0][0] as Record<
      string,
      unknown
    >;
    expect(filter).toMatchObject({
      visibility: 'PUBLIC',
      isHidden: { $ne: true },
    });
    expect(filter.ownerId).toEqual({ $nin: [new Types.ObjectId(author)] });
  });

  it('BON-02 returns the entry a concurrent save created when the unique index refuses a second one', async () => {
    const { service, hotels, favourites } = setup();
    const target = oid();
    const existing = entry(FavouriteType.Hotel, target);
    hotels.exists.mockReturnValue(query({ _id: target }));
    hotels.find.mockReturnValue(
      query([
        {
          _id: target,
          name: 'Nile View',
          cityId: '1',
          countryCode: 'EG',
          ratingAvg: 0,
          ratingCount: 0,
          photos: [],
        },
      ]),
    );
    favourites.findOne
      .mockReturnValueOnce(query(null))
      .mockReturnValueOnce(query(existing));
    favourites.create.mockRejectedValue(
      Object.assign(new Error('dup'), { code: 11000 }),
    );

    const dto = await service.save(
      user,
      FavouriteType.Hotel,
      target.toHexString(),
    );
    expect(dto).toEqual({
      id: existing._id.toHexString(),
      type: 'HOTEL',
      targetId: target.toHexString(),
      savedAt: existing.createdAt,
      available: true,
      hotel: {
        name: 'Nile View',
        cityId: '1',
        cityName: 'Cairo',
        countryCode: 'EG',
        averageRating: null,
      },
    });
  });

  it('BON-02 rethrows a database error that is not a duplicate', async () => {
    const { service, hotels, favourites } = setup();
    hotels.exists.mockReturnValue(query({ _id: oid() }));
    favourites.findOne.mockReturnValue(query(null));
    favourites.create.mockRejectedValue(new Error('down'));
    await expect(
      service.save(user, FavouriteType.Hotel, oid().toHexString()),
    ).rejects.toThrow('down');
  });

  it('BON-02 lists live details and marks items that are gone as unavailable', async () => {
    const { service, favourites, hotels, itineraries, reference } = setup();
    const liveHotel = entry(FavouriteType.Hotel);
    const goneHotel = entry(FavouriteType.Hotel);
    const liveTrip = entry(FavouriteType.Itinerary);
    const goneTrip = entry(FavouriteType.Itinerary);
    favourites.find.mockReturnValue(
      query([liveTrip, liveHotel, goneTrip, goneHotel]),
    );
    favourites.countDocuments.mockReturnValue(query(4));
    hotels.find.mockReturnValue(
      query([
        {
          _id: liveHotel.targetId,
          name: 'Nile View',
          cityId: '1',
          countryCode: 'EG',
          starClass: 4,
          ratingAvg: 4.5,
          ratingCount: 2,
          photos: ['/a.jpg', '/b.jpg'],
        },
      ]),
    );
    itineraries.find.mockReturnValue(
      query([
        {
          _id: liveTrip.targetId,
          title: 'Egypt',
          startDate: '2027-03-01',
          countries: ['EG'],
          days: [{}, {}, {}],
        },
      ]),
    );

    const page = await service.list(user, { page: 1 });

    expect(page.total).toBe(4);
    expect(page.items.map((i) => [i.type, i.available])).toEqual([
      ['ITINERARY', true],
      ['HOTEL', true],
      ['ITINERARY', false],
      ['HOTEL', false],
    ]);
    expect(page.items[0].itinerary).toEqual({
      title: 'Egypt',
      startDate: '2027-03-01',
      days: 3,
      countries: ['EG'],
    });
    expect(page.items[1].hotel).toEqual({
      name: 'Nile View',
      cityId: '1',
      cityName: 'Cairo',
      countryCode: 'EG',
      starClass: 4,
      averageRating: 4.5,
      photo: '/a.jpg',
    });
    expect(page.items[2]).not.toHaveProperty('itinerary');
    expect(page.items[3]).not.toHaveProperty('hotel');
    expect(reference.getCities).toHaveBeenCalledWith(['1']);
  });

  it('BON-02 filters the list by type and reads nothing else for an empty page', async () => {
    const { service, favourites, hotels, itineraries } = setup();
    favourites.find.mockReturnValue(query([]));
    favourites.countDocuments.mockReturnValue(query(0));

    const page = await service.list(user, {
      page: 1,
      type: FavouriteType.Hotel,
    });

    expect(page.items).toEqual([]);
    expect(favourites.find.mock.calls[0][0]).toEqual({
      userId: new Types.ObjectId(user.id),
      type: { $eq: 'HOTEL' },
    });
    expect(hotels.find).not.toHaveBeenCalled();
    expect(itineraries.find).not.toHaveBeenCalled();
  });

  it('BON-02 answers which ids are saved in the order asked, once each', async () => {
    const { service, favourites } = setup();
    const [a, b, c] = [oid(), oid(), oid()];
    favourites.find.mockReturnValue(query([{ targetId: a }, { targetId: c }]));

    const res = await service.saved(user, FavouriteType.Hotel, [
      c.toHexString().toUpperCase(),
      b.toHexString(),
      a.toHexString(),
      c.toHexString(),
    ]);
    expect(res.ids).toEqual([c.toHexString(), a.toHexString()]);
  });

  it('BON-02 removes only the caller entry', async () => {
    const { service, favourites } = setup();
    const target = oid();
    await service.remove(user, FavouriteType.Itinerary, target.toHexString());
    expect(favourites.deleteOne).toHaveBeenCalledWith({
      userId: new Types.ObjectId(user.id),
      type: 'ITINERARY',
      targetId: target,
    });
  });
});
