import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import { Role } from '../../common/auth/auth.types';
import { ACCOUNT_ADMIN } from '../../common/contracts';
import { Hotel } from '../hotels';
import { Itinerary } from '../itineraries';
import { UsersService } from '../users';
import { FavouritesService } from './favourites.service';
import { FavouriteType } from './favourite-type';
import { Favourite } from './schemas/favourite.schema';

/** A Mongoose query that resolves to `value` through any chain of sort/lean/exec. */
const q = <T>(value: T) => {
  const query = {
    sort: () => query,
    lean: () => query,
    exec: () => Promise.resolve(value),
  };
  return query;
};

describe('FavouritesService (BON-02)', () => {
  const user = { id: new Types.ObjectId().toHexString(), role: Role.User };
  const favourites = {
    updateOne: jest.fn(),
    deleteOne: jest.fn(),
    find: jest.fn(),
  };
  const hotels = { find: jest.fn() };
  const itineraries = { find: jest.fn() };
  const accounts = { find: jest.fn() };
  const users = { deactivatedIds: jest.fn() };
  let service: FavouritesService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        FavouritesService,
        { provide: getModelToken(Favourite.name), useValue: favourites },
        { provide: getModelToken(Hotel.name), useValue: hotels },
        { provide: getModelToken(Itinerary.name), useValue: itineraries },
        { provide: ACCOUNT_ADMIN, useValue: accounts },
        { provide: UsersService, useValue: users },
      ],
    }).compile();
    service = moduleRef.get(FavouritesService);
  });
  beforeEach(() => {
    jest.resetAllMocks();
    users.deactivatedIds.mockResolvedValue([]);
    favourites.updateOne.mockReturnValue({ exec: () => Promise.resolve({}) });
    favourites.deleteOne.mockReturnValue({ exec: () => Promise.resolve({}) });
  });

  const hotelId = new Types.ObjectId();

  it('BON-02 saves a visible hotel with one upsert', async () => {
    hotels.find.mockReturnValue(q([{ _id: hotelId }]));
    await expect(
      service.add(user, FavouriteType.Hotel, hotelId.toHexString()),
    ).resolves.toEqual({
      type: 'HOTEL',
      targetId: hotelId.toHexString(),
      favourited: true,
    });
    expect(favourites.updateOne).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'HOTEL' }),
      { $setOnInsert: {} },
      expect.objectContaining({ upsert: true }),
    );
  });

  it('BON-02 only looks for active hotels and public, visible itineraries', async () => {
    hotels.find.mockReturnValue(q([]));
    await expect(
      service.add(user, FavouriteType.Hotel, hotelId.toHexString()),
    ).rejects.toMatchObject({ status: 404 });
    expect(hotels.find.mock.calls[0][0]).toMatchObject({ isActive: true });
    expect(favourites.updateOne).not.toHaveBeenCalled();

    users.deactivatedIds.mockResolvedValue([
      new Types.ObjectId().toHexString(),
    ]);
    itineraries.find.mockReturnValue(q([]));
    await expect(
      service.add(user, FavouriteType.Itinerary, hotelId.toHexString()),
    ).rejects.toMatchObject({ status: 404 });
    expect(itineraries.find.mock.calls[0][0]).toMatchObject({
      visibility: 'PUBLIC',
      isHidden: { $ne: true },
      ownerId: { $nin: expect.any(Array) },
    });
  });

  it('BON-02 treats a lost duplicate-key race as saved, but rethrows other errors', async () => {
    hotels.find.mockReturnValue(q([{ _id: hotelId }]));
    favourites.updateOne.mockReturnValue({
      exec: () =>
        Promise.reject(Object.assign(new Error('dup'), { code: 11000 })),
    });
    await expect(
      service.add(user, FavouriteType.Hotel, hotelId.toHexString()),
    ).resolves.toMatchObject({ favourited: true });
    favourites.updateOne.mockReturnValue({
      exec: () => Promise.reject(new Error('boom')),
    });
    await expect(
      service.add(user, FavouriteType.Hotel, hotelId.toHexString()),
    ).rejects.toThrow('boom');
  });

  it('BON-02 removes without checking the target (idempotent)', async () => {
    await expect(
      service.remove(user, FavouriteType.Itinerary, hotelId.toHexString()),
    ).resolves.toEqual({
      type: 'ITINERARY',
      targetId: hotelId.toHexString(),
      favourited: false,
    });
    expect(hotels.find).not.toHaveBeenCalled();
    expect(itineraries.find).not.toHaveBeenCalled();
  });

  it('BON-02 lists only visible targets, newest first, 10 per page, with a correct total', async () => {
    const rows = Array.from({ length: 13 }, (_, i) => ({
      type: FavouriteType.Hotel,
      targetId: new Types.ObjectId(),
      createdAt: new Date(2026, 0, 30 - i),
    }));
    // The third row's hotel is no longer active.
    const visible = rows.filter((_, i) => i !== 2);
    favourites.find.mockReturnValue(q(rows));
    hotels.find.mockImplementation((filter: { _id: { $in: unknown[] } }) =>
      q(
        filter._id.$in.length > 10
          ? visible.map((r) => ({ _id: r.targetId }))
          : visible
              .filter((r) =>
                filter._id.$in.some((id) => String(id) === String(r.targetId)),
              )
              .map((r) => ({
                _id: r.targetId,
                name: 'H',
                cityId: 'cairo',
                countryCode: 'EG',
                ratingAvg: 4,
                ratingCount: 2,
                photos: [],
              })),
      ),
    );
    const page2 = await service.list(user, 2);
    expect(page2).toMatchObject({ page: 2, total: 12, totalPages: 2 });
    expect(page2.items).toHaveLength(2);
    const page1 = await service.list(user, 1);
    expect(page1.items).toHaveLength(10);
    expect(page1.items.map((i) => i.targetId)).not.toContain(
      rows[2].targetId.toHexString(),
    );
    expect(page1.items[0].hotel).toMatchObject({ name: 'H', photo: null });
    expect(page1.items[0].itinerary).toBeNull();
  });

  it('BON-02 returns the saved ids', async () => {
    const a = new Types.ObjectId();
    favourites.find.mockReturnValue(q([{ targetId: a }]));
    await expect(service.ids(user, FavouriteType.Hotel)).resolves.toEqual({
      ids: [a.toHexString()],
    });
  });
});
