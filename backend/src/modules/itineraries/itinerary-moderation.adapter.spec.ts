import { Types } from 'mongoose';
import {
  ModeratableContentType,
  type ContentModeration,
  type ItineraryBudgets,
} from '../../common/contracts';
import { ItineraryModerationAdapter } from './itinerary-moderation.adapter';
import { ItineraryVisibility } from './schemas/itinerary.schema';

const ID = new Types.ObjectId();
const OWNER = new Types.ObjectId();
const SESSION = {} as never;

const chain = (value: unknown) => ({
  session: jest.fn().mockReturnThis(),
  lean: jest.fn().mockReturnThis(),
  exec: jest.fn().mockResolvedValue(value),
});

function setup(found: unknown = null) {
  const itineraries = {
    findById: jest.fn(() => chain(found)),
    updateOne: jest.fn(() => chain({ modifiedCount: 1 })),
    deleteOne: jest.fn(() => chain({ deletedCount: 1 })),
  };
  const activities = {
    find: jest.fn(() =>
      chain([{ images: ['/uploads/activities/a.jpg'] }, { images: undefined }]),
    ),
    deleteMany: jest.fn(() => chain({})),
  };
  const service = {
    deleteUnusedImages: jest.fn().mockResolvedValue(undefined),
  };
  const registry: jest.Mocked<ContentModeration> = {
    register: jest.fn(),
    get: jest.fn(),
  };
  const budgets = {
    deleteForItinerary: jest.fn().mockResolvedValue(undefined),
  } as unknown as jest.Mocked<ItineraryBudgets>;
  const adapter = new ItineraryModerationAdapter(
    itineraries as never,
    activities as never,
    service as never,
    registry,
    budgets,
  );
  return { adapter, itineraries, activities, service, registry, budgets };
}

describe('ItineraryModerationAdapter: GEN-09, GEN-10 itineraries as moderatable content', () => {
  it('registers itself for ITINERARY at start-up', () => {
    const { adapter, registry } = setup();
    adapter.onModuleInit();
    expect(registry.register).toHaveBeenCalledWith(adapter);
    expect(adapter.type).toBe(ModeratableContentType.Itinerary);
  });

  it('starts without a moderation module (nothing to register with)', () => {
    const adapter = new ItineraryModerationAdapter(
      {} as never,
      {} as never,
      {} as never,
    );
    expect(() => adapter.onModuleInit()).not.toThrow();
  });

  it('describes an itinerary: owner as author, PRIVATE as not public', async () => {
    const { adapter } = setup({
      _id: ID,
      ownerId: OWNER,
      visibility: ItineraryVisibility.Private,
      isHidden: false,
    });
    await expect(adapter.find(ID.toHexString())).resolves.toEqual({
      id: ID.toHexString(),
      authorId: OWNER.toHexString(),
      isHidden: false,
      isPublic: false,
    });
  });

  it('answers null/false for a malformed id without querying (no CastError)', async () => {
    const { adapter, itineraries } = setup(null);
    await expect(adapter.find(ID.toHexString())).resolves.toBeNull();
    await expect(adapter.find('nope')).resolves.toBeNull();
    await expect(adapter.setHidden('nope', true, SESSION)).resolves.toBe(false);
    await expect(adapter.remove('nope', SESSION)).resolves.toBeNull();
    expect(itineraries.findById).toHaveBeenCalledTimes(1);
    expect(itineraries.updateOne).not.toHaveBeenCalled();
    expect(itineraries.deleteOne).not.toHaveBeenCalled();
  });

  it('hides only an itinerary that is not hidden yet, in the caller session', async () => {
    const { adapter, itineraries } = setup();
    await expect(
      adapter.setHidden(ID.toHexString(), true, SESSION),
    ).resolves.toBe(true);
    expect(itineraries.updateOne).toHaveBeenCalledWith(
      { _id: ID.toHexString(), isHidden: { $ne: true } },
      { $set: { isHidden: true } },
      { session: SESSION },
    );
  });

  it('removes the itinerary with its activities, and cleans budgets and images only after commit', async () => {
    const { adapter, activities, service, budgets } = setup();
    const removed = await adapter.remove(ID.toHexString(), SESSION);
    expect(activities.deleteMany).toHaveBeenCalledWith(
      { itineraryId: ID.toHexString() },
      { session: SESSION },
    );
    expect(budgets.deleteForItinerary).not.toHaveBeenCalled();
    expect(service.deleteUnusedImages).not.toHaveBeenCalled();

    await removed!.afterCommit();
    expect(budgets.deleteForItinerary).toHaveBeenCalledWith(ID.toHexString());
    expect(service.deleteUnusedImages).toHaveBeenCalledWith([
      '/uploads/activities/a.jpg',
    ]);
  });

  it('answers null when the itinerary was already gone', async () => {
    const { adapter, itineraries, activities } = setup();
    itineraries.deleteOne.mockReturnValueOnce(chain({ deletedCount: 0 }));
    await expect(adapter.remove(ID.toHexString(), SESSION)).resolves.toBeNull();
    expect(activities.deleteMany).not.toHaveBeenCalled();
  });

  it('GEN-10 view returns a hidden private itinerary with its title (owner as author)', async () => {
    const at = new Date('2026-11-18T10:00:00Z');
    const { adapter } = setup({
      _id: ID,
      ownerId: OWNER,
      title: 'Cairo',
      isHidden: true,
      createdAt: at,
      updatedAt: at,
    });
    await expect(adapter.view(ID.toHexString())).resolves.toEqual({
      id: ID.toHexString(),
      authorId: OWNER.toHexString(),
      isHidden: true,
      createdAt: at,
      updatedAt: at,
      title: 'Cairo',
      text: 'Cairo',
    });
  });

  it('GEN-10 view is null for an unknown id, and a malformed id is not even queried', async () => {
    const { adapter, itineraries } = setup(null);
    await expect(adapter.view(ID.toHexString())).resolves.toBeNull();
    itineraries.findById.mockClear();
    await expect(adapter.view('nope')).resolves.toBeNull();
    expect(itineraries.findById).not.toHaveBeenCalled();
  });
});
