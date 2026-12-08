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
  MAX_GUESTS,
  MAX_ROOMS,
  type HotelsField,
  type HotelsQuery,
} from '../model/itinerary-search';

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
