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
  emptyActivityForm,
  toCreateActivityBody,
  toUpdateActivityBody,
  type Currency,
} from '../model/activity-form';
import type { Activity, ItineraryDay } from '../model/days';
import { ActivityForm } from './activity-form';
import { ActivityPhotos } from './activity-photos';

/** Which activity dialog is open: add to a day, edit one, or manage one's photos. */
export type ActivityDialogState =
  | { kind: 'add'; day: ItineraryDay; currency: string }
  | { kind: 'edit'; activity: Activity; currency: string }
  | { kind: 'photos'; activity: Activity }
  | null;

type Props = {
  itineraryId: string;
  state: ActivityDialogState;
  currencies: readonly Currency[];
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
  onClose,
  onSaved,
  onActivityChange,
}: Props) {
  const digits = new Map(currencies.map((c) => [c.code, c.minorUnits]));
  const digitsOf = (code: string) => digits.get(code) ?? 2;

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
