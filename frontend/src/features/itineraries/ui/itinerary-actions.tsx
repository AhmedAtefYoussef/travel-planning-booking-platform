'use client';

import { useState } from 'react';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { Globe, Lock, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/ui/dialog';
import { Spinner } from '@/shared/ui/spinner';
import { deleteItinerary, updateItinerary } from '../api/itineraries-api';
import { refreshPublicItinerary } from '../api/public-cache.action';
import type { Itinerary } from '../model/days';
import { errorText, withErrorText } from '../model/error-text';
import {
  formValuesOf,
  otherVisibility,
  toUpdateBody,
} from '../model/itinerary-form';
import { ItineraryForm, type CountryOption } from './itinerary-form';

type Props = {
  itinerary: Pick<
    Itinerary,
    'id' | 'title' | 'countries' | 'startDate' | 'visibility'
  >;
  countries: readonly CountryOption[];
};

/**
 * Expires the cached public page before the next screen is shown (ITN-20: a Private itinerary
 * leaves public view at once). The change itself is already saved, so a failure here is not
 * reported: the public page then catches up within its cache window.
 */
async function expirePublicPage(id: string): Promise<void> {
  try {
    await refreshPublicItinerary(id);
  } catch {
    // Covered by PUBLIC_CACHE_LIFE.
  }
}

/**
 * Owner actions on an itinerary: edit its details (ITN-01), switch Public/Private (ITN-20) and
 * delete it after confirmation (ITN-01, GEN-03). Each change is saved by the API, then the page
 * re-renders from the server so dates and groups always come from the API.
 */
export function ItineraryActions({ itinerary, countries }: Props) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [switching, setSwitching] = useState(false);
  const original = formValuesOf(itinerary);
  const next = otherVisibility(itinerary.visibility);

  async function switchVisibility() {
    setSwitching(true);
    try {
      await updateItinerary(itinerary.id, { visibility: next });
      toast.success(
        next === 'PUBLIC'
          ? 'Your itinerary is public: anyone can find and read it.'
          : 'Your itinerary is private again and no longer in public search.',
      );
      await expirePublicPage(itinerary.id);
      router.refresh();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setSwitching(false);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogTrigger asChild>
          <Button variant="outline" size="sm">
            <Pencil aria-hidden="true" />
            Edit details
          </Button>
        </DialogTrigger>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Edit itinerary</DialogTitle>
            <DialogDescription>
              Changing the start date moves every day&apos;s date with it.
            </DialogDescription>
          </DialogHeader>
          <ItineraryForm
            countries={countries}
            defaultValues={original}
            submitLabel="Save changes"
            onCancel={() => setEditing(false)}
            onSubmit={async (values) => {
              const body = toUpdateBody(values, original);
              if (body) {
                await updateItinerary(itinerary.id, body);
                toast.success('Itinerary saved.');
                await expirePublicPage(itinerary.id);
                router.refresh();
              }
              setEditing(false);
            }}
          />
        </DialogContent>
      </Dialog>

      <Button
        variant="outline"
        size="sm"
        onClick={switchVisibility}
        disabled={switching}
        aria-busy={switching}
      >
        {switching ? (
          <Spinner label="Saving" />
        ) : next === 'PUBLIC' ? (
          <Globe aria-hidden="true" />
        ) : (
          <Lock aria-hidden="true" />
        )}
        {next === 'PUBLIC' ? 'Make public' : 'Make private'}
      </Button>

      <ConfirmDialog
        trigger={
          <Button variant="destructive" size="sm">
            <Trash2 aria-hidden="true" />
            Delete
          </Button>
        }
        title={`Delete “${itinerary.title}”?`}
        description="Its days, activities, photos and budget entries are deleted for good, and it leaves public search. Copies other travellers already cloned are not affected."
        confirmLabel="Delete itinerary"
        destructive
        onConfirm={async () => {
          try {
            await deleteItinerary(itinerary.id);
          } catch (e) {
            // The dialog shows this message: keep the recovery hint (GEN-16).
            throw withErrorText(e);
          }
          await expirePublicPage(itinerary.id);
          toast.success('Itinerary deleted.');
          router.replace(ROUTES.myItineraries as Route);
        }}
      />
    </div>
  );
}
