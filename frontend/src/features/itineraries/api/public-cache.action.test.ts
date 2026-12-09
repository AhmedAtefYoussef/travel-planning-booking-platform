import { beforeEach, describe, expect, it, vi } from 'vitest';
import { refreshPublicItinerary } from './public-cache.action';

const { updateTag, has } = vi.hoisted(() => ({
  updateTag: vi.fn(),
  has: vi.fn(),
}));

vi.mock('next/cache', () => ({ updateTag }));
vi.mock('next/headers', () => ({ cookies: async () => ({ has }) }));

const ID = '6b17de8e27dd54c1fe18cbac';

describe('refreshPublicItinerary (ITN-20, ITN-21)', () => {
  beforeEach(() => {
    updateTag.mockReset();
    has.mockReset();
  });

  it('expires the public page of an itinerary for a signed-in caller', async () => {
    has.mockReturnValue(true);
    await refreshPublicItinerary(ID);
    expect(has).toHaveBeenCalledWith('access_token');
    expect(updateTag).toHaveBeenCalledWith(`itinerary-${ID}`);
  });

  it('does nothing for a guest, so the cache cannot be kept cold from outside', async () => {
    has.mockReturnValue(false);
    await refreshPublicItinerary(ID);
    expect(updateTag).not.toHaveBeenCalled();
  });

  it('ignores anything that is not an itinerary id', async () => {
    has.mockReturnValue(true);
    await refreshPublicItinerary('../../etc');
    expect(updateTag).not.toHaveBeenCalled();
  });
});
