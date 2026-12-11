import { BedDouble } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import {
  isHotelId,
  listHref,
  parseStay,
  reviewsHref,
  reviewsPage,
  RoomSelection,
  roomsPage,
  searchQuery,
  SelectionBar,
  StayForm,
  type Stay,
} from '@/features/hotels';
import {
  FreeRooms,
  getFreeRooms,
  getHotelDetails,
  getHotelReviews,
  HotelPolicies,
  HotelProfile,
  HotelReviews,
} from '@/features/hotels/server';
import { FavouriteButton } from '@/features/favourites';
import { publicEnv } from '@/shared/config/env';
import { ROUTES } from '@/shared/config/routes';
import { nightsBetween } from '@/shared/lib/dates';
import { BackLink } from '@/shared/ui/back-link';
import { EmptyState } from '@/shared/ui/empty-state';
import { FormAlert } from '@/shared/ui/form-alert';
import { Skeleton } from '@/shared/ui/skeleton';

/**
 * HTL-02: the title carries the hotel's name. getHotelDetails is memoised per request, so this and
 * the page share one API call; an unreachable API falls back to a generic title instead of failing.
 */
export async function generateMetadata({
  params,
}: PageProps<'/hotels/[id]'>): Promise<Metadata> {
  const { id } = await params;
  const details = isHotelId(id)
    ? await getHotelDetails(id).catch(() => undefined)
    : null;
  if (details === null) return { title: 'Hotel not found' };
  if (details === undefined) return { title: 'Hotel details' };
  return {
    title: details.hotel.name,
    description: `${details.hotel.name}: photos, amenities, policies, guest reviews and the rooms free for your stay.`,
  };
}

type SearchParams = Record<string, string | string[] | undefined>;

/**
 * FE-08 hotel details (HTL-02, HTL-09, HTL-10, HTL-15, HTL-24). Rendering (brief section 9): dynamic SSR.
 * The profile and reviews are public but live (a moderator can edit or deactivate the hotel, guests
 * add reviews), so they render per request inside Suspense and are never cached. Reviews have their
 * own boundary keyed by page, so paging through them never reloads the profile skeleton. The search
 * that led here stays in the URL, so "Back to results" returns to the same list.
 */
export default function HotelPage({
  params,
  searchParams,
}: PageProps<'/hotels/[id]'>) {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8">
      <Suspense fallback={<ProfileSkeleton />}>
        <HotelSection
          params={params}
          searchParams={searchParams as Promise<SearchParams>}
        />
      </Suspense>
    </main>
  );
}

async function HotelSection({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!isHotelId(id)) notFound();
  const details = await getHotelDetails(id);
  if (!details) notFound();

  const search = searchQuery(query);
  const page = reviewsPage(query);
  const freePage = roomsPage(query);
  const stay = parseStay(query);
  const stayKey =
    stay.status === 'ok'
      ? `${stay.stay.checkIn}:${stay.stay.checkOut}:${stay.stay.guests}`
      : stay.status;
  const currency = publicEnv.NEXT_PUBLIC_PLATFORM_CURRENCY;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink href={search ? `${ROUTES.hotels}?${search}` : ROUTES.hotels}>
          {search ? 'Back to results' : 'Search hotels'}
        </BackLink>
        <FavouriteButton type="HOTEL" id={id} name={details.hotel.name} />
      </div>
      <HotelProfile details={details} />
      <div className="grid gap-8 lg:grid-cols-[1fr_22rem] lg:items-start">
        <section aria-labelledby="rooms-heading" className="grid gap-4">
          <h2 id="rooms-heading" className="text-lg font-semibold">
            Rooms
          </h2>
          <StayForm
            key={`stay:${stayKey}`}
            hotelId={id}
            values={stay.status === 'ok' ? stay.stay : stay.values}
            searchQuery={search}
            errors={stay.status === 'invalid' ? stay.errors : undefined}
          />
          {stay.status === 'ok' ? (
            // Keyed by the stay: new dates start a new pick; paging rooms keeps it.
            <RoomSelection key={`pick:${stayKey}`}>
              <Suspense
                key={`rooms:${stayKey}:${freePage}`}
                fallback={<RoomsSkeleton />}
              >
                <Rooms
                  hotelId={id}
                  stay={stay.stay}
                  page={freePage}
                  query={query}
                />
              </Suspense>
              <SelectionBar hotelId={id} stay={stay.stay} currency={currency} />
            </RoomSelection>
          ) : (
            <EmptyState
              icon={BedDouble}
              title="Choose your dates"
              description="Pick check-in and check-out dates and the number of guests to see the rooms free for your stay."
            />
          )}
        </section>
        <HotelPolicies hotel={details.hotel} />
      </div>
      <Suspense key={`reviews:${page}`} fallback={<ReviewsSkeleton />}>
        <Reviews hotelId={id} page={page} query={query} />
      </Suspense>
    </>
  );
}

async function Rooms({
  hotelId,
  stay,
  page,
  query,
}: {
  hotelId: string;
  stay: Stay;
  page: number;
  query: SearchParams;
}) {
  const outcome = await getFreeRooms(hotelId, stay, page);
  if (!outcome.ok && 'notFound' in outcome) notFound();
  if (!outcome.ok)
    return (
      <FormAlert
        message={
          Object.values(outcome.errors).filter(Boolean).join(' ') ||
          `${outcome.message} Please choose other dates.`
        }
      />
    );
  return (
    <FreeRooms
      rooms={outcome.page}
      currency={publicEnv.NEXT_PUBLIC_PLATFORM_CURRENCY}
      nights={nightsBetween(stay.checkIn, stay.checkOut)}
      hrefFor={(p) => listHref(hotelId, query, 'roomsPage', p)}
    />
  );
}

function RoomsSkeleton() {
  return (
    <div role="status" aria-label="Loading free rooms" className="grid gap-3">
      {[0, 1].map((i) => (
        <Skeleton key={i} className="h-24 w-full rounded-xl" />
      ))}
    </div>
  );
}

async function Reviews({
  hotelId,
  page,
  query,
}: {
  hotelId: string;
  page: number;
  query: SearchParams;
}) {
  const reviews = await getHotelReviews(hotelId, page);
  if (!reviews) return null;
  return (
    <HotelReviews
      reviews={reviews}
      hrefFor={(p) => reviewsHref(hotelId, query, p)}
    />
  );
}

function ProfileSkeleton() {
  return (
    <div role="status" aria-label="Loading hotel" className="grid gap-4">
      <Skeleton className="h-9 w-2/3" />
      <Skeleton className="h-5 w-1/2" />
      <Skeleton className="aspect-[3/1] w-full rounded-xl" />
      <Skeleton className="h-24 w-full" />
    </div>
  );
}

function ReviewsSkeleton() {
  return (
    <div role="status" aria-label="Loading reviews" className="grid gap-3">
      <Skeleton className="h-6 w-32" />
      {[0, 1].map((i) => (
        <Skeleton key={i} className="h-24 w-full rounded-xl" />
      ))}
    </div>
  );
}
