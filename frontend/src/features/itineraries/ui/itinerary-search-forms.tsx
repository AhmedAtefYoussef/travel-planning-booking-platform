import { Search } from 'lucide-react';
import { formatCalendarDate } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { FormField } from '@/shared/ui/form-field';
import { Input } from '@/shared/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/select';
import { cityLabel, dayRangeLabel, type CityGroup } from '../model/days';
import {
  CABINS,
  MAX_GUESTS,
  MAX_PASSENGERS,
  MAX_ROOMS,
  type FlightsField,
  type FlightsQuery,
  type HotelsField,
  type HotelsQuery,
} from '../model/itinerary-search';

const CABIN_NAMES: Record<(typeof CABINS)[number], string> = {
  ECONOMY: 'Economy',
  PREMIUM_ECONOMY: 'Premium economy',
  BUSINESS: 'Business',
  FIRST: 'First',
};

const formClass =
  'grid items-start gap-4 rounded-xl border bg-card p-4 text-card-foreground';

/** Shows an invalid value as typed, so it can be corrected next to its message. */
function shown<F extends string>(
  field: F,
  value: string | number | undefined,
  errors: Partial<Record<F, string>>,
  raw: Partial<Record<F, string>>,
): string {
  return errors[field]
    ? (raw[field] ?? '')
    : value === undefined
      ? ''
      : String(value);
}

/**
 * ITN-25: which city group (its city and dates), how many guests and rooms. A plain GET form, so
 * the search works before JavaScript loads and has a shareable URL.
 */
export function ItineraryHotelsForm({
  action,
  groups,
  query,
  errors,
  raw,
}: {
  action: string;
  groups: readonly CityGroup[];
  query: HotelsQuery;
  errors: Partial<Record<HotelsField, string>>;
  raw: Partial<Record<HotelsField, string>>;
}) {
  return (
    <form
      action={action}
      method="get"
      role="search"
      aria-label="Find hotels for a city group"
      className={`${formClass} sm:grid-cols-[2fr_1fr_1fr]`}
    >
      <FormField label="City and dates" error={errors.group}>
        {(c) => (
          <Select name="group" defaultValue={String(query.group)}>
            <SelectTrigger
              id={c.id}
              aria-invalid={c['aria-invalid']}
              aria-describedby={c['aria-describedby']}
              className="w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {groups.map((g, i) => (
                <SelectItem key={`${i}-${g.cityId}`} value={String(i + 1)}>
                  {cityLabel(g)} · {dayRangeLabel(g)} ·{' '}
                  {formatCalendarDate(g.startDate)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </FormField>
      <FormField label="Guests" error={errors.guests}>
        {(c) => (
          <Input
            {...c}
            name="guests"
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_GUESTS}
            defaultValue={shown('guests', query.guests, errors, raw)}
          />
        )}
      </FormField>
      <FormField label="Rooms" error={errors.rooms}>
        {(c) => (
          <Input
            {...c}
            name="rooms"
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_ROOMS}
            defaultValue={shown('rooms', query.rooms, errors, raw)}
          />
        )}
      </FormField>
      <div className="sm:col-span-3">
        <Button type="submit">
          <Search aria-hidden="true" />
          Find hotels
        </Button>
      </div>
    </form>
  );
}

/**
 * ITN-26: where the traveller flies from, one way or round trip, the dates (prefilled from the
 * itinerary's first and last day), passengers and cabin. A plain GET form.
 */
export function ItineraryFlightsForm({
  action,
  airports,
  defaults,
  query,
  errors,
  raw,
}: {
  action: string;
  airports: readonly { iataCode: string; name: string }[];
  /** The itinerary's first and last day, used when the dates are not set. */
  defaults: { departureDate: string; returnDate: string };
  query: FlightsQuery;
  errors: Partial<Record<FlightsField, string>>;
  raw: Partial<Record<FlightsField, string>>;
}) {
  return (
    <form
      action={action}
      method="get"
      role="search"
      aria-label="Find flights to the itinerary"
      className={`${formClass} sm:grid-cols-2 lg:grid-cols-4`}
    >
      <FormField
        label="From"
        required
        error={errors.origin}
        className="sm:col-span-2"
      >
        {(c) => (
          <Select name="origin" defaultValue={query.origin}>
            <SelectTrigger
              id={c.id}
              aria-invalid={c['aria-invalid']}
              aria-describedby={c['aria-describedby']}
              className="w-full"
            >
              <SelectValue placeholder="Choose the airport you fly from" />
            </SelectTrigger>
            <SelectContent>
              {airports.map((a) => (
                <SelectItem key={a.iataCode} value={a.iataCode}>
                  {a.name} ({a.iataCode})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </FormField>

      <fieldset className="grid gap-2 sm:col-span-2">
        <legend className="mb-1 text-sm font-medium">Trip</legend>
        <div className="flex flex-wrap gap-4 text-sm">
          {(
            [
              ['ONE_WAY', 'One way'],
              ['ROUND_TRIP', 'Round trip'],
            ] as const
          ).map(([value, label]) => (
            <label key={value} className="flex items-center gap-2">
              <input
                type="radio"
                name="tripType"
                value={value}
                defaultChecked={query.tripType === value}
                className="size-4 accent-primary"
              />
              {label}
            </label>
          ))}
        </div>
        {errors.tripType ? (
          <p className="text-sm text-destructive">{errors.tripType}</p>
        ) : null}
      </fieldset>

      <FormField
        label="Departure"
        hint="Defaults to the first day."
        error={errors.departureDate}
      >
        {(c) => (
          <Input
            {...c}
            name="departureDate"
            type="date"
            defaultValue={
              errors.departureDate
                ? (raw.departureDate ?? '')
                : (query.departureDate ?? defaults.departureDate)
            }
          />
        )}
      </FormField>
      <FormField
        label="Return"
        hint="Round trips only. Defaults to the last day."
        error={errors.returnDate}
      >
        {(c) => (
          <Input
            {...c}
            name="returnDate"
            type="date"
            defaultValue={
              errors.returnDate
                ? (raw.returnDate ?? '')
                : (query.returnDate ?? defaults.returnDate)
            }
          />
        )}
      </FormField>

      <FormField label="Cabin" error={errors.cabinClass}>
        {(c) => (
          <Select name="cabinClass" defaultValue={query.cabinClass ?? 'any'}>
            <SelectTrigger
              id={c.id}
              aria-invalid={c['aria-invalid']}
              aria-describedby={c['aria-describedby']}
              className="w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="any">Any cabin</SelectItem>
              {CABINS.map((cabin) => (
                <SelectItem key={cabin} value={cabin}>
                  {CABIN_NAMES[cabin]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </FormField>

      <div className="grid grid-cols-3 gap-3 sm:col-span-2 lg:col-span-3">
        {(
          [
            ['adults', 'Adults', 1],
            ['children', 'Children', 0],
            ['infants', 'Infants', 0],
          ] as const
        ).map(([field, label, min]) => (
          <FormField key={field} label={label} error={errors[field]}>
            {(c) => (
              <Input
                {...c}
                name={field}
                type="number"
                inputMode="numeric"
                min={min}
                max={MAX_PASSENGERS}
                defaultValue={shown(field, query[field], errors, raw)}
              />
            )}
          </FormField>
        ))}
      </div>

      <div className="sm:col-span-2 lg:col-span-4">
        <Button type="submit">
          <Search aria-hidden="true" />
          Find flights
        </Button>
      </div>
    </form>
  );
}
