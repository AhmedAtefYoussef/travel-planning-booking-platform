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
import { ROUTES } from '@/shared/config/routes';
import {
  analyticsHref,
  type ParsedAnalyticsQuery,
} from '../model/analytics-filters';
import type {
  AdminAnalytics,
  AnalyticsResult,
  ProviderAnalytics,
} from '../model/types';
import { FilterDate, FilterForm } from './filter-controls';
import { ListFailureNotice } from './list-states';

const PROVIDER_LABELS: Record<ProviderAnalytics['type'], string> = {
  AIRLINE: 'Airline',
  HOTEL: 'Hotel',
};

/**
 * The admin analytics dashboard (BON-01): a period form, the period's totals, and bookings and
 * revenue per provider with a bar of each one's share of net revenue. Presentational: no fetching.
 * `result` is null when the period is backwards and the API was not called.
 */
export function AnalyticsView({
  query,
  result,
}: {
  query: ParsedAnalyticsQuery;
  result: AnalyticsResult | null;
}) {
  const { period, rangeError } = query;
  const apiErrors = result && !result.ok ? result.fieldErrors : {};
  return (
    <div className="grid gap-6">
      <FilterForm
        action={ROUTES.adminAnalytics}
        label="Choose a period"
        active={false}
      >
        <FilterDate
          name="from"
          label="Paid from"
          value={period.from}
          error={apiErrors.from}
        />
        <FilterDate
          name="to"
          label="Paid until"
          value={period.to}
          error={rangeError ?? apiErrors.to}
        />
      </FilterForm>

      {result === null ? null : !result.ok ? (
        <ListFailureNotice failure={result} retryHref={analyticsHref(period)} />
      ) : (
        <AnalyticsReport data={result.data} />
      )}
    </div>
  );
}

function AnalyticsReport({ data }: { data: AdminAnalytics }) {
  const money = (minor: number) => formatMoney(minor, data.currency);
  const periodText = `${formatCalendarDate(data.from)} to ${formatCalendarDate(data.to)}`;
  return (
    <section aria-label="Analytics" className="grid gap-6">
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Paid bookings" value={String(data.totals.bookings)} />
        <Stat label="Cancelled" value={String(data.totals.cancelled)} />
        <Stat label="Paid" value={money(data.totals.grossMinor)} />
        <Stat label="Net revenue" value={money(data.totals.netMinor)} />
      </dl>
      {data.providers.length === 0 ? (
        <EmptyState
          title="No paid bookings in this period"
          description={`Nothing was paid from ${periodText}. Try a longer period.`}
        />
      ) : (
        <ProvidersTable data={data} money={money} periodText={periodText} />
      )}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card size="sm">
      <CardContent className="grid gap-1">
        <dt className="text-sm text-muted-foreground">{label}</dt>
        <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
      </CardContent>
    </Card>
  );
}

function ProvidersTable({
  data,
  money,
  periodText,
}: {
  data: AdminAnalytics;
  money: (minor: number) => string;
  periodText: string;
}) {
  const top = Math.max(...data.providers.map((p) => p.netMinor), 0);
  return (
    <Table>
      <TableCaption>
        Bookings and revenue per provider, paid from {periodText}. Net revenue
        is what was paid minus refunds.
      </TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>Provider</TableHead>
          <TableHead>Type</TableHead>
          <TableHead className="text-right">Bookings</TableHead>
          <TableHead className="text-right">Cancelled</TableHead>
          <TableHead className="text-right">Paid</TableHead>
          <TableHead className="text-right">Refunded</TableHead>
          <TableHead className="text-right">Net revenue</TableHead>
          <TableHead className="w-40">
            <span className="sr-only">Share of the top net revenue</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {data.providers.map((p) => (
          <TableRow key={`${p.type}:${p.id}`}>
            <TableCell className="font-medium whitespace-normal">
              {p.name}
            </TableCell>
            <TableCell>{PROVIDER_LABELS[p.type]}</TableCell>
            <TableCell className="text-right tabular-nums">
              {p.bookings}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {p.cancelled}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {money(p.grossMinor)}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {money(p.refundedMinor)}
            </TableCell>
            <TableCell className="text-right font-medium tabular-nums">
              {money(p.netMinor)}
            </TableCell>
            <TableCell>
              <div aria-hidden className="h-2 w-full rounded-full bg-muted">
                <div
                  className="h-2 rounded-full bg-primary"
                  style={{
                    width: `${top > 0 ? Math.max(0, (p.netMinor / top) * 100) : 0}%`,
                  }}
                />
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
