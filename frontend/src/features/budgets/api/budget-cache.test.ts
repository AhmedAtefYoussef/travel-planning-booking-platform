import { beforeEach, describe, expect, it, vi } from 'vitest';

const refresh = vi.hoisted(() => vi.fn());
vi.mock('@/features/itineraries', () => ({ refreshPublicItinerary: refresh }));
const client = vi.hoisted(() => ({
  POST: vi.fn(),
  PATCH: vi.fn(),
  DELETE: vi.fn(),
}));
vi.mock('@/shared/api/client', () => ({
  api: client,
  unwrap: (p: Promise<unknown>) => p,
}));

import { createEntry, deleteEntry, updateEntry } from './entries-api';
import {
  createTransport,
  deleteTransport,
  updateTransport,
} from './transport-api';

beforeEach(() => {
  refresh.mockReset().mockResolvedValue(undefined);
  Object.values(client).forEach((fn) => fn.mockReset());
});

describe('changing a budget expires the cached public itinerary page (ITN-18, ITN-21)', () => {
  it('after adding and editing an entry', async () => {
    client.POST.mockResolvedValue({ id: 'e1', itineraryId: 'it1' });
    client.PATCH.mockResolvedValue({ id: 'e1', itineraryId: 'it1' });
    await createEntry('it1', 'd1', {} as never);
    await updateEntry('e1', {} as never);
    expect(refresh).toHaveBeenCalledTimes(2);
    expect(refresh).toHaveBeenCalledWith('it1');
  });

  it('after deleting an entry or a transport cost', async () => {
    client.DELETE.mockResolvedValue(undefined);
    await deleteEntry('e1', 'it1');
    await deleteTransport('t1', 'it2');
    expect(refresh).toHaveBeenNthCalledWith(1, 'it1');
    expect(refresh).toHaveBeenNthCalledWith(2, 'it2');
  });

  it('after adding and editing a transport cost', async () => {
    client.POST.mockResolvedValue({ id: 't1', itineraryId: 'it3' });
    client.PATCH.mockResolvedValue({ id: 't1', itineraryId: 'it3' });
    await createTransport('it3', {} as never);
    await updateTransport('t1', {} as never);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('does not fail a saved change when the cache refresh fails', async () => {
    refresh.mockRejectedValue(new Error('offline'));
    client.POST.mockResolvedValue({ id: 'e1', itineraryId: 'it1' });
    await expect(createEntry('it1', 'd1', {} as never)).resolves.toMatchObject({
      id: 'e1',
    });
  });

  it('does not refresh when the API refused the change', async () => {
    client.PATCH.mockRejectedValue(new Error('400'));
    await expect(updateEntry('e1', {} as never)).rejects.toThrow('400');
    expect(refresh).not.toHaveBeenCalled();
  });
});
