'use client';

import { HeartOff } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { describeApiError } from '@/shared/api/describe-error';
import { Button } from '@/shared/ui/button';
import { Spinner } from '@/shared/ui/spinner';
import { removeFavourite } from '../api/favourites-api';
import type { FavouriteType } from '../model/favourites';

/** BON-02: takes one item off the favourites page, then re-renders the list. */
export function RemoveFavourite({
  type,
  id,
  name,
}: {
  type: FavouriteType;
  id: string;
  name: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function remove() {
    setPending(true);
    try {
      await removeFavourite(type, id);
      toast.success('Removed from your favourites.');
      router.refresh();
    } catch (error) {
      toast.error(describeApiError(error).message);
      setPending(false);
    }
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={remove}
      disabled={pending}
      aria-label={`Remove ${name} from favourites`}
    >
      {pending ? <Spinner label="Removing" /> : <HeartOff aria-hidden="true" />}
      Remove
    </Button>
  );
}
