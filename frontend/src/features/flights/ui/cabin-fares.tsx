import { Briefcase, Users } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { formatMoney } from '@/shared/lib/format';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/ui/table';
import { CABIN_LABELS, type CabinClass } from '../model/search-params';

export type CabinFare = {
  id: string;
  class: string;
  priceMinor: number;
  seatsAvailable: number;
  freeBags: number;
  maxKgPerBag: number;
};

type CabinFaresProps = {
  cabins: readonly CabinFare[];
  currency: string;
  /** Seats the party needs (adults + children; infants sit on a lap). */
  seatsNeeded: number;
  /** False when the flight can no longer be booked: no Book buttons at all. */
  bookable: boolean;
  /** The cabin chosen in search, highlighted. */
  highlightedId?: string;
  /** Checkout link for one cabin. */
  bookHref: (cabinId: string) => string;
};

/**
 * FLT-17 cabins and fares. Phones (below `sm`) get one card per cabin with its own Book button, so
 * the main action is never hidden in a sideways-scrolling table; wider screens keep the table.
 * Only one of the two is displayed, so screen readers and the Tab key meet each cabin once.
 */
export function CabinFares({
  cabins,
  currency,
  seatsNeeded,
  bookable,
  highlightedId,
  bookHref,
}: CabinFaresProps) {
  const rows = cabins.map((cabin) => ({
    cabin,
    label: CABIN_LABELS[cabin.class as CabinClass] ?? cabin.class,
    fare: formatMoney(cabin.priceMinor, currency),
    bags: `${cabin.freeBags} × ${cabin.maxKgPerBag} kg`,
    highlighted: cabin.id === highlightedId,
    canBook: bookable && cabin.seatsAvailable >= seatsNeeded,
  }));

  const action = (row: (typeof rows)[number], className?: string) =>
    row.canBook ? (
      <Button
        asChild
        size="sm"
        variant={row.highlighted ? 'default' : 'outline'}
        className={className}
      >
        <Link href={bookHref(row.cabin.id) as Route}>Book {row.label}</Link>
      </Button>
    ) : bookable ? (
      <span className="text-xs text-muted-foreground">Not enough seats</span>
    ) : null;

  return (
    <>
      <ul aria-label="Cabins" className="grid gap-3 sm:hidden">
        {rows.map((row) => (
          <li
            key={row.cabin.id}
            aria-current={row.highlighted ? 'true' : undefined}
            className={cn(
              'grid gap-3 rounded-lg border p-4',
              row.highlighted && 'border-primary bg-primary/5',
            )}
          >
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-medium">{row.label}</span>
              <span className="text-right">
                <span className="block text-lg font-semibold">{row.fare}</span>
                <span className="block text-xs text-muted-foreground">
                  per passenger
                </span>
              </span>
            </div>
            <dl className="grid gap-1 text-sm text-muted-foreground">
              <div className="flex items-center gap-2">
                <Users aria-hidden="true" className="size-4" />
                <dt className="sr-only">Seats left</dt>
                <dd>
                  {row.cabin.seatsAvailable} seat
                  {row.cabin.seatsAvailable === 1 ? '' : 's'} left
                </dd>
              </div>
              <div className="flex items-center gap-2">
                <Briefcase aria-hidden="true" className="size-4" />
                <dt className="sr-only">Free baggage</dt>
                <dd>{row.bags} free</dd>
              </div>
            </dl>
            {action(row, 'h-11 w-full')}
          </li>
        ))}
      </ul>

      <div className="hidden sm:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Cabin</TableHead>
              <TableHead>Fare</TableHead>
              <TableHead>Seats left</TableHead>
              <TableHead>Free baggage</TableHead>
              <TableHead>
                <span className="sr-only">Action</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow
                key={row.cabin.id}
                className={cn(row.highlighted && 'bg-primary/5')}
                aria-current={row.highlighted ? 'true' : undefined}
              >
                <TableCell className="font-medium">{row.label}</TableCell>
                <TableCell>{row.fare}</TableCell>
                <TableCell>{row.cabin.seatsAvailable}</TableCell>
                <TableCell>{row.bags}</TableCell>
                <TableCell className="text-right">{action(row)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
