import type { Route } from 'next';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/button';
import { FormField } from '@/shared/ui/form-field';
import { Input } from '@/shared/ui/input';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/select';
import type { City } from '../model/day-plan';
import { MAX_DAYS } from '../model/day-plan';
import {
  ANY,
  KEYWORD_MAX,
  type PublicSearch,
  type PublicSearchErrors,
  type PublicSearchField,
} from '../model/public-search';

type Props = {
  search: PublicSearch;
  errors: PublicSearchErrors;
  /** The values as typed: an invalid one is shown again so it can be corrected. */
  raw: Partial<Record<PublicSearchField, string>>;
  countries: readonly { code: string; name: string }[];
  cities: readonly City[];
};

/**
 * ITN-21: keyword (title, country or city), country, city and trip length. A plain GET form, so
 * search works before JavaScript loads and every search has a shareable URL.
 */
export function PublicSearchForm({
  search,
  errors,
  raw,
  countries,
  cities,
}: Props) {
  const shown = (field: 'q' | 'minDays' | 'maxDays') =>
    errors[field] ? (raw[field] ?? '') : (search[field] ?? '');
  const countryName = new Map(countries.map((c) => [c.code, c.name]));
  const citiesByCountry = countries
    .map((c) => ({
      country: c,
      cities: cities
        .filter((city) => city.countryCode === c.code)
        .sort((a, b) => a.name.localeCompare(b.name)),
    }))
    .filter((g) => g.cities.length > 0);

  return (
    <form
      action={ROUTES.itineraries}
      method="get"
      role="search"
      aria-label="Search public itineraries"
      className="grid items-start gap-4 rounded-xl border bg-card p-4 text-card-foreground sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_0.7fr_0.7fr]"
    >
      <FormField
        label="Keyword"
        hint="Matches the title, a country or a city."
        error={errors.q}
        className="sm:col-span-2 lg:col-span-1"
      >
        {(c) => (
          <Input
            {...c}
            name="q"
            type="search"
            defaultValue={shown('q')}
            maxLength={KEYWORD_MAX}
            placeholder="Nile, Tokyo, honeymoon…"
          />
        )}
      </FormField>

      <FormField label="Country" error={errors.country}>
        {(c) => (
          <Select name="country" defaultValue={search.country ?? ANY}>
            <SelectTrigger
              id={c.id}
              aria-invalid={c['aria-invalid']}
              aria-describedby={c['aria-describedby']}
              className="w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>Any country</SelectItem>
              {countries.map((country) => (
                <SelectItem key={country.code} value={country.code}>
                  {country.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </FormField>

      <FormField label="City" error={errors.city}>
        {(c) => (
          <Select name="city" defaultValue={search.city ?? ANY}>
            <SelectTrigger
              id={c.id}
              aria-invalid={c['aria-invalid']}
              aria-describedby={c['aria-describedby']}
              className="w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>Any city</SelectItem>
              {citiesByCountry.map((g) => (
                <SelectGroup key={g.country.code}>
                  <SelectLabel>
                    {countryName.get(g.country.code) ?? g.country.code}
                  </SelectLabel>
                  {g.cities.map((city) => (
                    <SelectItem key={city.cityId} value={city.cityId}>
                      {city.name}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
        )}
      </FormField>

      <FormField label="Min days" error={errors.minDays}>
        {(c) => (
          <Input
            {...c}
            name="minDays"
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_DAYS}
            defaultValue={shown('minDays')}
          />
        )}
      </FormField>

      <FormField label="Max days" error={errors.maxDays}>
        {(c) => (
          <Input
            {...c}
            name="maxDays"
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_DAYS}
            defaultValue={shown('maxDays')}
          />
        )}
      </FormField>

      <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-5">
        <Button type="submit">
          <Search aria-hidden="true" />
          Search
        </Button>
        <Button asChild variant="ghost">
          <Link href={ROUTES.itineraries as Route}>Clear filters</Link>
        </Button>
      </div>
    </form>
  );
}
