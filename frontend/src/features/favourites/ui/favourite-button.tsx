'use client';

import { Heart } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useAuth, useRequireSignIn } from '@/features/auth';
import { describeApiError } from '@/shared/api/describe-error';
import { isApiError } from '@/shared/api/errors';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/button';
import {
  fetchSavedIds,
  removeFavourite,
  saveFavourite,
} from '../api/favourites-api';
import type { FavouriteType } from '../model/favourites';

/**
 * BON-02 heart on a hotel or public itinerary page. Travellers save or remove it in one click; the
 * heart changes at once and goes back if the API refuses. A guest is sent to log in and comes back
 * to this page (ACC-10). Admins and moderators cannot have favourites, so they see no button.
 */
export function FavouriteButton({
  type,
  id,
  name,
}: {
  type: FavouriteType;
  id: string;
  /** For the accessible label, e.g. "Nile View Hotel". */
  name: string;
}) {
  const { state } = useAuth();
  const { requireSignIn, signInIfUnauthenticated } = useRequireSignIn();
  const isTraveller =
    state.status === 'authenticated' && state.user.role === 'USER';
  // null while the saved state is still being read.
  const [saved, setSaved] = useState<boolean | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!isTraveller) return;
    let cancelled = false;
    fetchSavedIds(type, [id])
      .then((ids) => {
        if (!cancelled) setSaved(ids.includes(id));
      })
      // Unknown state: show an empty heart; a click will set it either way.
      .catch(() => {
        if (!cancelled) setSaved(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isTraveller, type, id]);

  if (state.status === 'authenticated' && !isTraveller) return null;

  const kind = type === 'HOTEL' ? 'hotel' : 'itinerary';

  async function toggle() {
    if (!requireSignIn()) return;
    const next = !saved;
    setSaved(next);
    setPending(true);
    try {
      if (next) await saveFavourite(type, id);
      else await removeFavourite(type, id);
      toast.success(
        next ? 'Saved to your favourites.' : 'Removed from your favourites.',
      );
    } catch (error) {
      setSaved(!next);
      if (signInIfUnauthenticated(error)) return;
      toast.error(
        isApiError(error) && error.status === 404
          ? `This ${kind} is no longer available to save.`
          : describeApiError(error).message,
      );
    } finally {
      setPending(false);
    }
  }

  const loading = state.status === 'loading' || (isTraveller && saved === null);
  return (
    <Button
      type="button"
      variant="outline"
      onClick={toggle}
      disabled={loading || pending}
      aria-pressed={isTraveller ? Boolean(saved) : undefined}
      aria-label={
        saved ? `Remove ${name} from favourites` : `Save ${name} to favourites`
      }
      title={saved ? 'Saved to favourites' : `Save this ${kind}`}
    >
      <Heart
        aria-hidden="true"
        className={cn(saved && 'fill-current text-destructive')}
      />
      {saved ? 'Saved' : 'Save'}
    </Button>
  );
}
