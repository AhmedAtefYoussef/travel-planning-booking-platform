'use client';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { toast } from 'sonner';
import { formatCalendarDate } from '@/shared/lib/format';
import { addDay, updateDay } from '../api/itineraries-api';
import {
  EMPTY_DAY_FORM,
  toAddDayBody,
  toUpdateDayBody,
  type City,
} from '../model/day-plan';
import { cityLabel, type Itinerary, type ItineraryDay } from '../model/days';
import { DayForm } from './day-form';

/** What both day dialogs need to render the city picker. */
type DayFormContext = {
  itinerary: Itinerary;
  cities: readonly City[];
  citiesError: string | null;
  countryNames: Readonly<Record<string, string>>;
  onRetryCities: () => void;
  /** Takes the itinerary the API returned. */
  onAccept: (next: Itinerary) => void;
};

/** ITN-05: appends a day at the end of the trip, starting from the last day's city. */
export function AddDayDialog({
  open,
  onOpenChange,
  dayCount,
  lastCityId,
  ...context
}: DayFormContext & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dayCount: number;
  lastCityId: string | undefined;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add day {dayCount + 1}</DialogTitle>
          <DialogDescription>
            It is added at the end of the trip. You can move it afterwards.
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <DayForm
            cities={context.cities}
            citiesError={context.citiesError}
            onRetryCities={context.onRetryCities}
            countryCodes={context.itinerary.countries}
            countryNames={context.countryNames}
            defaultValues={{
              ...EMPTY_DAY_FORM,
              // Most trips stay a while: start from the last day's city.
              cityId: lastCityId ?? '',
            }}
            submitLabel="Add day"
            onCancel={() => onOpenChange(false)}
            onSubmit={async (values) => {
              const next = await addDay(
                context.itinerary.id,
                toAddDayBody(values),
              );
              context.onAccept(next);
              onOpenChange(false);
              toast.success(`Day ${next.dayCount} added.`);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/** ITN-05, ITN-09: changes a day's city and notes; sends nothing when nothing changed. */
export function EditDayDialog({
  day,
  onClose,
  ...context
}: DayFormContext & { day: ItineraryDay | null; onClose: () => void }) {
  return (
    <Dialog
      open={day !== null}
      onOpenChange={(open) => (open ? null : onClose())}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit day {day?.dayNumber}</DialogTitle>
          <DialogDescription>
            {day ? formatCalendarDate(day.date) : null}
          </DialogDescription>
        </DialogHeader>
        {day ? (
          <DayForm
            cities={context.cities}
            citiesError={context.citiesError}
            onRetryCities={context.onRetryCities}
            countryCodes={context.itinerary.countries}
            countryNames={context.countryNames}
            defaultValues={{ cityId: day.cityId, notes: day.notes }}
            currentCity={{ cityId: day.cityId, name: cityLabel(day) }}
            submitLabel="Save day"
            onCancel={onClose}
            onSubmit={async (values) => {
              const body = toUpdateDayBody(values, day);
              if (body) {
                context.onAccept(
                  await updateDay(context.itinerary.id, day.id, body),
                );
                toast.success(`Day ${day.dayNumber} saved.`);
              }
              onClose();
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
