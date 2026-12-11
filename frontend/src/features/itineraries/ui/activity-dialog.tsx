'use client';

import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { createActivity, updateActivity } from '../api/itineraries-api';
import {
  activityFormValuesOf,
  costEditable,
  digitsLookup,
  emptyActivityForm,
  toCreateActivityBody,
  toUpdateActivityBody,
  type Currency,
} from '../model/activity-form';
import type { Activity, ItineraryDay } from '../model/days';
import { ActivityForm } from './activity-form';
import { ActivityPhotos } from './activity-photos';

/** The day's city and its IANA zone (null when unknown), which name the activity time (GEN-06). */
export type ActivityPlace = { cityName: string; timeZone: string | null };

/** Which activity dialog is open: add to a day, edit one, or manage one's photos. */
export type ActivityDialogState =
  | { kind: 'add'; day: ItineraryDay; currency: string; place: ActivityPlace }
  | {
      kind: 'edit';
      activity: Activity;
      currency: string;
      place: ActivityPlace;
    }
  | { kind: 'photos'; activity: Activity }
  | null;

type Props = {
  itineraryId: string;
  state: ActivityDialogState;
  currencies: readonly Currency[];
  /** Why the currency list is missing, if it failed to load. */
  currenciesError: string | null;
  onClose: () => void;
  /** Called after any saved change, so the planner reloads costs and subtotals from the API. */
  onSaved: () => Promise<void>;
  /** The activity as the API returned it after a photo change (keeps the dialog current). */
  onActivityChange: (activity: Activity) => void;
};

/** ITN-10 / ITN-12: one dialog for adding and editing activities and managing their photos. */
export function ActivityDialog({
  itineraryId,
  state,
  currencies,
  currenciesError,
  onClose,
  onSaved,
  onActivityChange,
}: Props) {
  const digitsOf = digitsLookup(currencies);
  // An edited activity whose saved cost is in an unknown currency keeps that cost untouched.
  const costLocked =
    state?.kind === 'edit' && !costEditable(state.activity, digitsOf);
  const lockReason =
    currenciesError ??
    (costLocked && state?.kind === 'edit'
      ? `This cost is in ${state.activity.currency}, which is no longer supported, so it cannot be changed here.`
      : null);

  return (
    <Dialog
      open={state !== null}
      onOpenChange={(open) => (open ? null : onClose())}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {state?.kind === 'add' ? (
          <>
            <DialogHeader>
              <DialogTitle>
                Add an activity to day {state.day.dayNumber}
              </DialogTitle>
              <DialogDescription>
                You can add photos once the activity is saved.
              </DialogDescription>
            </DialogHeader>
            <ActivityForm
              currencies={currencies}
              place={state.place}
              costLockedReason={currenciesError}
              defaultValues={emptyActivityForm(state.currency)}
              submitLabel="Add activity"
              onCancel={onClose}
              onSubmit={async (values) => {
                await createActivity(
                  itineraryId,
                  state.day.id,
                  toCreateActivityBody(values, digitsOf),
                );
                await onSaved();
                onClose();
                toast.success('Activity added.');
              }}
            />
          </>
        ) : state?.kind === 'edit' ? (
          <>
            <DialogHeader>
              <DialogTitle>Edit activity</DialogTitle>
              <DialogDescription>
                Clear the time or the cost to remove it.
              </DialogDescription>
            </DialogHeader>
            <ActivityForm
              currencies={currencies}
              place={state.place}
              costLockedReason={lockReason}
              defaultValues={activityFormValuesOf(
                state.activity,
                digitsOf,
                state.currency,
              )}
              submitLabel="Save activity"
              onCancel={onClose}
              onSubmit={async (values) => {
                const body = toUpdateActivityBody(
                  values,
                  state.activity,
                  digitsOf,
                  lockReason !== null,
                );
                if (body) {
                  await updateActivity(state.activity.id, body);
                  await onSaved();
                  toast.success('Activity saved.');
                }
                onClose();
              }}
            />
          </>
        ) : state?.kind === 'photos' ? (
          <>
            <DialogHeader>
              <DialogTitle>Photos of {state.activity.name}</DialogTitle>
              <DialogDescription>
                Photos appear with the activity, also on the public page when
                the itinerary is public.
              </DialogDescription>
            </DialogHeader>
            <ActivityPhotos
              activity={state.activity}
              onChange={(updated) => {
                onActivityChange(updated);
                void onSaved();
              }}
            />
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
