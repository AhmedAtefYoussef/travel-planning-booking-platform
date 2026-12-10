import { Types } from 'mongoose';
import { PublicItinerariesProvider } from './public-itineraries.provider';
import { ItineraryVisibility } from './schemas/itinerary.schema';

/** BLG-13: the cards of itineraries attached to posts, without a database. */
describe('PublicItinerariesProvider attachments (BLG-13)', () => {
  const id = new Types.ObjectId();
  const owner = new Types.ObjectId();
  const exec = jest.fn();
  const lean = jest.fn(() => ({ exec }));
  const find = jest.fn(() => ({ lean }));
  const findOne = jest.fn(() => ({ lean }));
  const provider = new PublicItinerariesProvider({ find, findOne } as never);
  const row = {
    _id: id,
    title: 'Egypt in a week',
    countries: ['EG'],
    days: [{}, {}, {}],
  };
  beforeEach(() => jest.clearAllMocks());

  it('BLG-13 findOwned filters by owner and returns the compact card', async () => {
    exec.mockResolvedValueOnce(row);
    const card = await provider.findOwned(
      owner.toHexString(),
      id.toHexString(),
    );
    expect(findOne).toHaveBeenCalledWith(
      { _id: id, ownerId: owner },
      expect.anything(),
    );
    expect(card).toEqual({
      id: id.toHexString(),
      title: 'Egypt in a week',
      dayCount: 3,
      countries: ['EG'],
    });
  });

  it('BLG-13 findOwned is null for someone else’s or an unknown itinerary and for bad ids', async () => {
    exec.mockResolvedValueOnce(null);
    expect(
      await provider.findOwned(owner.toHexString(), id.toHexString()),
    ).toBeNull();
    expect(await provider.findOwned('nope', id.toHexString())).toBeNull();
    expect(findOne).toHaveBeenCalledTimes(1);
  });

  it('BLG-13 readers get public, unhidden itineraries only, in one query', async () => {
    exec.mockResolvedValueOnce([row]);
    const cards = await provider.attachments(
      [id.toHexString(), id.toHexString(), 'bad'],
      { publicOnly: true },
    );
    expect(find).toHaveBeenCalledTimes(1);
    expect(find).toHaveBeenCalledWith(
      {
        _id: { $in: [id] },
        visibility: ItineraryVisibility.Public,
        isHidden: { $ne: true },
      },
      expect.anything(),
    );
    expect(cards.get(id.toHexString())?.dayCount).toBe(3);
  });

  it('BLG-13 the author view has no visibility filter, and no ids means no query', async () => {
    exec.mockResolvedValueOnce([row]);
    await provider.attachments([id.toHexString()], { publicOnly: false });
    expect(find).toHaveBeenCalledWith(
      { _id: { $in: [id] } },
      expect.anything(),
    );
    find.mockClear();
    expect((await provider.attachments([], { publicOnly: true })).size).toBe(0);
    expect(find).not.toHaveBeenCalled();
  });
});
