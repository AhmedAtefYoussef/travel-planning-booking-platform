'use client';

import { HeartOff } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { describeApiError } from '@/shared/api/describe-error';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { removeFavourite } from '../api/favourites-api';
import type { FavouriteType } from '../model/favourites';

/** BON-02: takes one item off the favourites page after a confirmation (GEN-03), then re-renders the list. */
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
  async function remove() {
    try {
      await removeFavourite(type, id);
      toast.success('Removed from your favourites.');
      router.refresh();
    } catch (error) {
      toast.error(describeApiError(error).message);
    }
  }

  return (
    <ConfirmDialog
      title="Remove from favourites?"
      description={`${name} will be taken off your favourites list. You can add it again later.`}
      confirmLabel="Remove"
      destructive
      onConfirm={remove}
      trigger={
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={`Remove ${name} from favourites`}
        >
          <HeartOff aria-hidden="true" />
          Remove
        </Button>
      }
    />
  );
}
