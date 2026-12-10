import { ROUTES } from '@/shared/config/routes';

/** The owner's view of one itinerary (private, behind the /itineraries/mine guard). */
export function myItineraryPath(id: string): string {
  return `${ROUTES.myItineraries}/${encodeURIComponent(id)}`;
}

/** The public, read-only view of a Public itinerary (ITN-21). */
export function publicItineraryPath(id: string): string {
  return `${ROUTES.itineraries}/${encodeURIComponent(id)}`;
}

/** A list URL for a given page; page 1 keeps the bare path so it has one canonical URL. */
export function withPage(path: string, page: number): string {
  return page > 1 ? `${path}?page=${page}` : path;
}
