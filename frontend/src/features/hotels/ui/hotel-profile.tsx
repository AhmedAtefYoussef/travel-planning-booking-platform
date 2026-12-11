import { Hotel, MapPin, Star } from 'lucide-react';
import { FavouriteButton } from '@/features/favourites';
import { Badge } from '@/shared/ui/badge';
import type { HotelDetails } from '../api/details.server';

/** HTL-02 profile: name, stars, address, rating, photos, description and amenities. Server-safe. */
export function HotelProfile({ details }: { details: HotelDetails }) {
  const { hotel, ratingAvg, ratingCount } = details;
  const [cover, ...more] = hotel.photos;
  return (
    <section aria-labelledby="hotel-name" className="grid gap-4">
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 id="hotel-name" className="text-3xl font-semibold tracking-tight">
            {hotel.name}
          </h1>
          {/* BON-02: client-side state, so the page itself stays free of per-visitor data. */}
          <FavouriteButton
            type="HOTEL"
            targetId={hotel.id}
            name={hotel.name}
            variant="labelled"
          />
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {hotel.starClass ? (
            <span
              role="img"
              aria-label={`${hotel.starClass}-star hotel`}
              className="text-foreground"
            >
              {'★'.repeat(hotel.starClass)}
            </span>
          ) : null}
          <span className="flex items-center gap-1">
            <Star aria-hidden="true" className="size-3.5" />
            {ratingCount === 0
              ? 'No reviews yet'
              : `${ratingAvg.toFixed(1)} / 5 from ${ratingCount} review${ratingCount === 1 ? '' : 's'}`}
          </span>
          <span className="flex items-center gap-1">
            <MapPin aria-hidden="true" className="size-3.5" />
            {hotel.address}
          </span>
        </div>
      </div>

      {cover ? (
        <div className="grid gap-2 sm:grid-cols-[2fr_1fr]">
          {/* eslint-disable-next-line @next/next/no-img-element -- served by the API through the /uploads rewrite */}
          <img
            src={cover}
            alt={`Photo of ${hotel.name}`}
            className="aspect-video w-full rounded-xl object-cover"
          />
          {more.length > 0 ? (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-1">
              {more.slice(0, 4).map((src, i) => (
                <li key={src}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- served by the API */}
                  <img
                    src={src}
                    alt={`Photo ${i + 2} of ${hotel.name}`}
                    loading="lazy"
                    className="aspect-video w-full rounded-lg object-cover"
                  />
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : (
        <div
          aria-hidden="true"
          className="flex aspect-[3/1] w-full items-center justify-center rounded-xl bg-muted text-muted-foreground"
        >
          <Hotel className="size-10" />
        </div>
      )}

      <p className="max-w-prose leading-relaxed whitespace-pre-line">
        {hotel.description}
      </p>

      {hotel.amenities.length > 0 ? (
        <div className="grid gap-2">
          <h2 className="text-lg font-semibold">Amenities</h2>
          <ul className="flex flex-wrap gap-2">
            {hotel.amenities.map((amenity) => (
              <li key={amenity}>
                <Badge variant="secondary">{amenity}</Badge>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
