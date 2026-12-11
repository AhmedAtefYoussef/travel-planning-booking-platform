'use client';

import { useRouter } from 'next/navigation';
import type { FavouriteType } from '../model/favourites';
import { FavouriteButton } from './favourite-button';

/** The heart on the favourites page: removing an entry reloads the list so it disappears. */
export function RemoveFavourite({
  type,
  targetId,
  name,
}: {
  type: FavouriteType;
  targetId: string;
  name: string;
}) {
  const router = useRouter();
  return (
    <FavouriteButton
      type={type}
      targetId={targetId}
      name={name}
      onChange={() => router.refresh()}
    />
  );
}
