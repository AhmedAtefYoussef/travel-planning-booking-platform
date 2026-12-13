'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import type { Route } from 'next';
import { useForm, type UseFormSetError } from 'react-hook-form';
import { z } from 'zod';
import { ROUTES } from '@/shared/config/routes';
import { useSave } from '@/shared/forms/use-save';
import { Button } from '@/shared/ui/button';
import { FormField } from '@/shared/ui/form-field';
import { Spinner } from '@/shared/ui/spinner';
import { linkBooking } from '../api/links-api';
import type { DayOption } from '../model/entries';
import {
  bookingOptionValue,
  parseBookingOption,
  type LinkableBooking,
} from '../model/links';
import { selectClass } from './entry-form';

const schema = z.object({
  booking: z
    .string()
    .refine((value) => parseBookingOption(value) !== null, 'Choose a booking.'),
  dayId: z.string().min(1, 'Choose a day.'),
});
type Values = z.infer<typeof schema>;

type LinkBookingFormProps = {
  itineraryId: string;
  /** Null when the traveller's bookings could not be read. */
  bookings: readonly LinkableBooking[] | null;
  days: readonly DayOption[];
};

/**
 * ITN-27 (bonus): picks one of the traveller's Confirmed or Completed flights or hotels and a day of
 * this itinerary. The API adds it to the budget with the booking's own amount (a flight as intercity
 * transport, a hotel as accommodation), so the totals above count it. The API stays the authority
 * (GEN-13): a booking already linked here, or no longer confirmed, comes back as a message.
 */
export function LinkBookingForm({
  itineraryId,
  bookings,
  days,
}: LinkBookingFormProps) {
  const first = bookings?.[0];
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      booking: first ? bookingOptionValue(first) : '',
      dayId: days[0]?.id ?? '',
    },
  });
  const { formState, register, setError } = form;
  // The API names the picked booking `bookingId` (or `type`); the form names it `booking`.
  const setApiError: UseFormSetError<Values> = (name, error, options) =>
    setError(name === 'dayId' ? 'dayId' : 'booking', error, options);
  const { save, formError } = useSave(setApiError, [
    'dayId',
    'bookingId',
    'type',
  ]);

  if (bookings === null) {
    return (
      <p className="text-sm text-muted-foreground">
        Your bookings could not be loaded right now. Refresh to try again.
      </p>
    );
  }
  if (days.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Add a day to the itinerary before linking a booking.
      </p>
    );
  }
  if (bookings.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        You have no confirmed flights or hotels to link yet. Bookings you have
        paid for show here; see{' '}
        <Link href={ROUTES.bookings as Route} className="underline">
          My bookings
        </Link>
        .
      </p>
    );
  }

  const flights = bookings.filter((b) => b.type === 'FLIGHT');
  const hotels = bookings.filter((b) => b.type === 'HOTEL');
  const submit = form.handleSubmit(async (values) => {
    const picked = parseBookingOption(values.booking);
    if (!picked) return;
    await save(
      () => linkBooking(itineraryId, { ...picked, dayId: values.dayId }),
      picked.type === 'FLIGHT'
        ? 'Flight added to the budget.'
        : 'Hotel stay added to the budget.',
    );
  });
  const { errors, isSubmitting } = formState;

  return (
    <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
      <FormField
        label="Booking"
        required
        error={errors.booking?.message}
        className="sm:col-span-2"
      >
        {(control) => (
          <select {...control} {...register('booking')} className={selectClass}>
            {flights.length > 0 ? (
              <optgroup label="Flights">
                {flights.map((b) => (
                  <option key={b.id} value={bookingOptionValue(b)}>
                    {b.label}
                  </option>
                ))}
              </optgroup>
            ) : null}
            {hotels.length > 0 ? (
              <optgroup label="Hotels">
                {hotels.map((b) => (
                  <option key={b.id} value={bookingOptionValue(b)}>
                    {b.label}
                  </option>
                ))}
              </optgroup>
            ) : null}
          </select>
        )}
      </FormField>
      <FormField label="Day" required error={errors.dayId?.message}>
        {(control) => (
          <select {...control} {...register('dayId')} className={selectClass}>
            {days.map((day) => (
              <option key={day.id} value={day.id}>
                {day.label}
              </option>
            ))}
          </select>
        )}
      </FormField>

      {formError ? (
        <p role="alert" className="text-sm text-destructive sm:col-span-2">
          {formError}
        </p>
      ) : null}

      <div className="sm:col-span-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? <Spinner label="Linking" /> : null}
          Link booking
        </Button>
      </div>
    </form>
  );
}
