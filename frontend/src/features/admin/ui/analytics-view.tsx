import { ROUTES } from '@/shared/config/routes';
import { formatCalendarDate, formatMoney } from '@/shared/lib/format';
import { Card, CardContent } from '@/shared/ui/card';
import { EmptyState } from '@/shared/ui/empty-state';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/ui/table';
import {
  ANALYTICS_TYPES,
  ANALYTICS_TYPE_LABELS,
  analyticsHref,
  type ParsedAnalyticsQuery,
} from '../model/analytics-filters';
import type { AdminAnalytics, AnalyticsResult } from '../model/types';
import { DailyChart } from './daily-chart';
import {
  FilterDate,
  FilterForm,
  FilterSelect,
  type FilterOption,
} from './filter-controls';
import { ListFailureNotice } from './list-states';

const TYPE_OPTIONS: FilterOption[] = ANALYTICS_TYPES.map((value) => ({
  value,
  label: ANALYTICS_TYPE_LABELS[value],
}));

/** Filters plus the result of one analytics request (BON-01). Presentational: no fetching. */
export function AnalyticsView({
  query,
  result,
}: {
  query: ParsedAnalyticsQuery;
  result: AnalyticsResult;
}) {
  const { filters, apiFilters, rangeError } = query;
  const apiErrors = result.ok ? {} : result.fieldErrors;
  return (
    <div className="grid gap-6">
      <FilterForm
        action={ROUTES.adminAnalytics}
        label="Choose the period"
        active={Object.values(filters).some(Boolean)}
      >
        <FilterDate
          name="from"
          label="From"
          value={filters.from}
          error={apiErrors.from}
        />
        <FilterDate
          name="to"
          label="To"
          value={filters.to}
          error={rangeError ?? apiErrors.to}
        />
        <FilterSelect
          name="type"
          label="Provider type"
          allLabel="Airlines and hotels"
          value={filters.type}
          options={TYPE_OPTIONS}
          error={apiErrors.type}
        />
      </FilterForm>
      <p className="text-sm text-muted-foreground">
        A payment counts on the day it was captured. Revenue is net of refunds
        for those payments. Leave the dates empty for the last 30 days.
      </p>

      {!result.ok ? (
        <ListFailureNotice
          failure={result}
          retryHref={analyticsHref(apiFilters)}
        />
      ) : result.data.providers.length === 0 ? (
        <EmptyState
          title="No payments in this period"
          description={`Nothing was captured from ${formatCalendarDate(result.data.period.from)} to ${formatCalendarDate(result.data.period.to)}. Try another period.`}
        />
      ) : (
        <Results data={result.data} />
      )}
    </div>
  );
}

function Results({ data }: { data: AdminAnalytics }) {
  const { totals, currency } = data;
  const money = (minor: number) => formatMoney(minor, currency);
  const tiles = [
    { label: 'Net revenue', value: money(totals.netRevenueMinor) },
    { label: 'Gross revenue', value: money(totals.grossRevenueMinor) },
    { label: 'Refunded', value: money(totals.refundedMinor) },
    { label: 'Bookings', value: String(totals.bookingsCount) },
    { label: 'Cancelled', value: String(totals.cancelledCount) },
  ];
  return (
    <>
      <p className="text-sm text-muted-foreground">
        {formatCalendarDate(data.period.from)} to{' '}
        {formatCalendarDate(data.period.to)}
      </p>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {tiles.map((tile) => (
          <Card key={tile.label} size="sm">
            <CardContent className="grid gap-1">
              <dt className="text-sm text-muted-foreground">{tile.label}</dt>
              <dd className="text-xl font-semibold tabular-nums">
                {tile.value}
              </dd>
            </CardContent>
          </Card>
        ))}
      </dl>
      <section aria-labelledby="daily-heading" className="grid gap-2">
        <h2 id="daily-heading" className="text-lg font-semibold">
          Net revenue per day
        </h2>
        <DailyChart daily={data.daily} currency={currency} />
      </section>
      <section aria-labelledby="providers-heading" className="grid gap-2">
        <h2 id="providers-heading" className="text-lg font-semibold">
          Providers
        </h2>
        <Table>
          <TableCaption className="sr-only">
            Providers, highest net revenue first
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead>Provider</TableHead>
              <TableHead>Type</TableHead>
              <TableHead className="text-right">Bookings</TableHead>
              <TableHead className="text-right">Cancelled</TableHead>
              <TableHead className="text-right">Gross</TableHead>
              <TableHead className="text-right">Refunded</TableHead>
              <TableHead className="text-right">Net</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.providers.map((p) => (
              <TableRow key={`${p.type}-${p.providerId}`}>
                <TableCell className="font-medium whitespace-normal">
                  {p.name}
                </TableCell>
                <TableCell>
                  {p.type === 'AIRLINE' ? 'Airline' : 'Hotel'}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {p.bookingsCount}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {p.cancelledCount}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {money(p.grossRevenueMinor)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {money(p.refundedMinor)}
                </TableCell>
                <TableCell className="text-right font-medium tabular-nums">
                  {money(p.netRevenueMinor)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
    </>
  );
}
