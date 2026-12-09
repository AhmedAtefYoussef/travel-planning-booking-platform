import 'server-only';
import { notFound } from 'next/navigation';
import { requireUser } from '@/features/auth/server';
import { serverApi } from '@/shared/api/server';
import type { Schemas } from '@/shared/api/types';
import { ROUTES } from '@/shared/config/routes';

export type ManagedHotel = Schemas['HotelDto'];

/**
 * The hotel this moderator manages (brief section 4: exactly one). The proxy and the section layout
 * already refused other roles; this is the page-level check close to the data (ACC-11).
 */
export async function assignedHotelId(
  path: string = ROUTES.hotelDashboard,
): Promise<string> {
  const user = await requireUser(path);
  const provider = user.assignedProvider;
  if (provider?.type !== 'HOTEL') notFound();
  return provider.providerId;
}

/**
 * The moderator's hotel profile, policies and photos (HTL-01, HTL-09, HTL-10). Per request, with the
 * session cookie. Returns null when the API hides the hotel: it answers 404 for a hotel an admin has
 * deactivated (ACC-15), and the page explains that instead of a bare not-found. Other failures
 * throw, so the route's error boundary offers a retry.
 */
export async function getManagedHotel(
  hotelId: string,
): Promise<ManagedHotel | null> {
  const api = await serverApi();
  const { data, response } = await api.GET('/api/hotels/{id}', {
    params: { path: { id: hotelId } },
  });
  if (data) return data.hotel;
  if (response.status === 404) return null;
  throw new Error(`Hotel dashboard request failed with ${response.status}`);
}
