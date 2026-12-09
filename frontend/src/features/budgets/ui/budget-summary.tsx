import { Wallet } from 'lucide-react';
import { formatCalendarDate, formatMoney } from '@/shared/lib/format';
import { EmptyState } from '@/shared/ui/empty-state';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/ui/table';
import type { BudgetSummary } from '../api/budgets.server';
import { categoryRows } from '../model/categories';

type BudgetSummaryViewProps = {
  summary: BudgetSummary;
  /** City names by id, from the itinerary; an unknown id is shown as it is. */
  cityNames: ReadonlyMap<string, string>;
};

/**
 * ITN-14 / ITN-18: the itinerary's total budget, broken down by category, by city stay and by day,
 * all in one currency, with the exchange rates and the date they are from. Read-only: entries are
 * added and edited on this page by the next FE-13 changes.
 */
export function BudgetSummaryView({
  summary,
  cityNames,
}: BudgetSummaryViewProps) {
  const money = (amountMinor: number) =>
    formatMoney(amountMinor, summary.currency);
  const city = (id: string) => cityNames.get(id) ?? id;

  if (summary.totalMinor === 0) {
    return (
      <EmptyState
        icon={Wallet}
        title="No costs yet"
        description="Budget entries, activity costs and intercity transport costs will be totalled here."
      />
    );
  }

  return (
    <div className="grid gap-8">
      <section aria-labelledby="budget-total" className="grid gap-2">
        <h2
          id="budget-total"
          className="text-sm font-medium text-muted-foreground"
        >
          Total budget
        </h2>
        <p className="text-3xl font-semibold">{money(summary.totalMinor)}</p>
        <RatesNote summary={summary} />
      </section>

      <Table>
        <TableCaption className="mt-0 mb-2 caption-top text-left text-base font-medium text-foreground">
          By category
        </TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Category</TableHead>
            <TableHead scope="col" className="text-right">
              Amount
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {categoryRows(summary.byCategory).map((row) => (
            <TableRow key={row.category}>
              <TableCell>{row.label}</TableCell>
              <TableCell className="text-right">
                {money(row.amountMinor)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell>Total</TableCell>
            <TableCell className="text-right">
              {money(summary.totalMinor)}
            </TableCell>
          </TableRow>
        </TableFooter>
      </Table>

      <Table>
        <TableCaption className="mt-0 mb-2 caption-top text-left text-base font-medium text-foreground">
          By city
        </TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">City</TableHead>
            <TableHead scope="col">Days</TableHead>
            <TableHead scope="col" className="text-right">
              Amount
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {summary.byCityGroup.map((group) => (
            <TableRow key={`${group.cityId}-${group.fromDay}`}>
              <TableCell>{city(group.cityId)}</TableCell>
              <TableCell>
                {group.fromDay === group.toDay
                  ? `Day ${group.fromDay} (${formatCalendarDate(group.fromDate)})`
                  : `Days ${group.fromDay}–${group.toDay} (${formatCalendarDate(group.fromDate)} – ${formatCalendarDate(group.toDate)})`}
              </TableCell>
              <TableCell className="text-right">
                {money(group.totalMinor)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Table>
        <TableCaption className="mt-0 mb-2 caption-top text-left text-base font-medium text-foreground">
          By day
        </TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Day</TableHead>
            <TableHead scope="col">Date</TableHead>
            <TableHead scope="col">City</TableHead>
            <TableHead scope="col" className="text-right">
              Amount
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {summary.byDay.map((day) => (
            <TableRow key={day.dayId}>
              <TableCell>Day {day.order}</TableCell>
              <TableCell>{formatCalendarDate(day.date)}</TableCell>
              <TableCell>{city(day.cityId)}</TableCell>
              <TableCell className="text-right">
                {money(day.totalMinor)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** ITN-18: which daily exchange rates were used, so the user knows how current the totals are. */
function RatesNote({ summary }: { summary: BudgetSummary }) {
  if (!summary.rateDate || summary.rates.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Every amount is already in {summary.currency}; nothing was converted.
      </p>
    );
  }
  return (
    <div className="grid gap-1 text-sm text-muted-foreground">
      <p>
        Converted to {summary.currency} with the exchange rates of{' '}
        <time dateTime={summary.rateDate}>
          {formatCalendarDate(summary.rateDate)}
        </time>
        .
      </p>
      <ul aria-label="Exchange rates used" className="flex flex-wrap gap-x-4">
        {summary.rates.map((rate) => (
          <li key={rate.from}>
            1 {rate.from} = {formatRate(rate.rate)} {summary.currency}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** An exchange rate rounded for reading (6 significant digits), e.g. 1.0869565… as 1.08696. */
function formatRate(rate: number): string {
  return rate.toLocaleString('en', { maximumSignificantDigits: 6 });
}
