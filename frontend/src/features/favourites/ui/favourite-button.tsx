'use client';

import { Heart } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useAuth, useRequireSignIn } from '@/features/auth';
import { describeApiError } from '@/shared/api/describe-error';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/button';
import {
  addFavourite,
  fetchFavouriteIds,
  removeFavourite,
} from '../api/favourites-api';
import { favouriteLabel, type FavouriteType } from '../model/favourites';

/**
 * The caller's saved ids per user and type, read once per page load and shared by every heart on
 * the page, so a list of ten cards makes one request, not ten. Toggles keep it current.
 */
const cache = new Map<string, Promise<Set<string>>>();

function savedIds(userId: string, type: FavouriteType): Promise<Set<string>> {
  const key = `${userId}:${type}`;
  let entry = cache.get(key);
  if (!entry) {
    entry = fetchFavouriteIds(type).then((ids) => new Set(ids));
    entry.catch(() => cache.delete(key));
    cache.set(key, entry);
  }
  return entry;
}

/** For tests: forget what was loaded. */
export function resetFavouriteCache() {
  cache.clear();
}

/**
 * BON-02: the heart toggle on hotel and public itinerary cards and detail pages. A Client Component
 * that loads its state in the browser, so the cached public pages around it stay identical for every
 * visitor. Guests are sent to sign in and come back (ACC-10); only the USER role can save (other
 * roles see nothing, the API would answer 403). Until the saved ids arrive the button is disabled,
 * so a press never races the first read. It is a toggle button (aria-pressed) with a fixed name.
 */
export function FavouriteButton({
  type,
  targetId,
  name,
  variant = 'icon',
  className,
  onChange,
}: {
  type: FavouriteType;
  targetId: string;
  /** The hotel or itinerary name, for the accessible label. */
  name: string;
  /** `icon` for cards, `labelled` ("Save" / "Saved") for detail pages. */
  variant?: 'icon' | 'labelled';
  className?: string;
  /** Called after the server accepted a change (the favourites page refreshes its list). */
  onChange?: (saved: boolean) => void;
}) {
  const { state } = useAuth();
  const { requireSignIn, signInIfUnauthenticated } = useRequireSignIn();
  const userId = state.status === 'authenticated' ? state.user.id : null;
  const isUser = state.status === 'authenticated' && state.user.role === 'USER';
  const [saved, setSaved] = useState(false);
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!userId || !isUser) return;
    let active = true;
    savedIds(userId, type)
      .then((ids) => {
        if (active) setSaved(ids.has(targetId));
      })
      .catch(() => {
        // Not known: the button works as a plain toggle, and the server treats repeats as no-ops.
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, [userId, isUser, type, targetId]);

  if (state.status === 'authenticated' && !isUser) return null;

  async function toggle() {
    if (!requireSignIn() || !userId) return;
    const next = !saved;
    setPending(true);
    try {
      if (next) await addFavourite(type, targetId);
      else await removeFavourite(type, targetId);
      setSaved(next);
      const ids = await savedIds(userId, type).catch(() => null);
      if (ids) {
        if (next) ids.add(targetId);
        else ids.delete(targetId);
      }
      toast.success(
        next ? 'Saved to your favourites.' : 'Removed from favourites.',
      );
      onChange?.(next);
    } catch (error) {
      if (!signInIfUnauthenticated(error)) {
        toast.error(describeApiError(error).message);
      }
    } finally {
      setPending(false);
    }
  }

  const loading = state.status === 'loading';
  return (
    <Button
      type="button"
      variant={
        variant === 'labelled' ? (saved ? 'secondary' : 'outline') : 'secondary'
      }
      size={variant === 'labelled' ? 'sm' : 'icon'}
      aria-pressed={saved}
      aria-label={favouriteLabel(name)}
      disabled={loading || pending || (isUser && !ready)}
      onClick={toggle}
      className={cn(variant === 'icon' && 'rounded-full shadow-sm', className)}
    >
      <Heart
        aria-hidden="true"
        className={saved ? 'fill-current text-destructive' : undefined}
      />
      {variant === 'labelled' ? (saved ? 'Saved' : 'Save') : null}
    </Button>
  );
}
