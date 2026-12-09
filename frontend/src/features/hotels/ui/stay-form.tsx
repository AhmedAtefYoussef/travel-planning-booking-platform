'use client';

import { CalendarSearch } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { Button } from '@/shared/ui/button';
import { DateRangeFields } from '@/shared/ui/date-range-fields';
import { FormField } from '@/shared/ui/form-field';
import { Input } from '@/shared/ui/input';
import {
  earliestCheckIn,
  MAX_GUESTS,
  MAX_STAY_NIGHTS,
} from '../model/search-params';
import {
  validateStayForm,
  type Stay,
  type StayErrorsWithGuests,
} from '../model/selection';

type StayFormProps = {
  hotelId: string;
  values: Stay;
  /** The search this page was opened with; the stay replaces its dates and guests. */
  searchQuery: string;
  /** Errors from the URL check, on their fields. */
  errors?: StayErrorsWithGuests;
};

/**
 * HTL-15 dates and guests for the free rooms. Submitting writes them into the URL (the room list
 * restarts at page 1), so the result can be refreshed and shared, and "Back to results" searches
 * the same stay.
 */
export function StayForm({
  hotelId,
  values,
  searchQuery,
  errors = {},
}: StayFormProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [stay, setStay] = useState({
    checkIn: values.checkIn,
    checkOut: values.checkOut,
  });
  const [guests, setGuests] = useState(String(values.guests));
  const [shown, setShown] = useState<StayErrorsWithGuests>(errors);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const next: Stay = {
      ...stay,
      guests: guests.trim() === '' ? Number.NaN : Number(guests),
    };
    const problems = validateStayForm(next);
    setShown(problems);
    if (Object.keys(problems).length) return;
    const q = new URLSearchParams(searchQuery);
    q.set('checkIn', next.checkIn);
    q.set('checkOut', next.checkOut);
    q.set('guests', String(next.guests));
    startTransition(() =>
      router.push(`/hotels/${hotelId}?${q.toString()}`, { scroll: false }),
    );
  };

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      aria-label="Your stay"
      className="grid gap-4 rounded-xl border bg-card p-4 text-card-foreground"
    >
      <DateRangeFields
        value={stay}
        onChange={setStay}
        errors={shown}
        minStart={earliestCheckIn()}
        maxNights={MAX_STAY_NIGHTS}
      />
      <div className="grid items-end gap-4 sm:grid-cols-[1fr_auto]">
        <FormField label="Guests" required error={shown.guests}>
          {(props) => (
            <Input
              {...props}
              type="number"
              name="guests"
              inputMode="numeric"
              min={1}
              max={MAX_GUESTS}
              value={guests}
              onChange={(e) => setGuests(e.target.value)}
            />
          )}
        </FormField>
        <Button type="submit" disabled={pending}>
          <CalendarSearch aria-hidden="true" />
          Show free rooms
        </Button>
      </div>
    </form>
  );
}
