import { formatMoney } from '@/shared/lib/format';
import { Pagination } from '@/shared/ui/pagination';
import { StatusBadge, bookingStatusLabel } from '@/shared/ui/status-badge';
import { Card, CardContent } from '@/shared/ui/card';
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
  BOOKING_STATUSES,
  BOOKING_TYPES,
  BOOKING_TYPE_LABELS,
  bookingsHref,
  type ParsedBookingsQuery,
} from '../model/bookings-filters';
import {
  bookingCreatedDate,
  bookingTravelDates,
} from '../model/bookings-format';
import type { AdminBooking, ListResult } from '../model/types';
import {
  FilterDate,
  FilterForm,
  FilterSelect,
  type FilterOption,
} from './filter-controls';
import { AdminListEmpty, ListFailureNotice } from './list-states';

const TYPE_OPTIONS: FilterOption[] = BOOKING_TYPES.map((value) => ({
  value,
  label: BOOKING_TYPE_LABELS[value],
}));
const STATUS_OPTIONS: FilterOption[] = BOOKING_STATUSES.map((value) => ({
  value,
  label: bookingStatusLabel(value),
}));

/** Filters plus the result of one admin bookings request (ACC-17). Presentational: no fetching. */
export function BookingsView({
  query,
  result,
}: {
  query: ParsedBookingsQuery;
  result: ListResult<AdminBooking>;
}) {
  const { filters, apiFilters, page, rangeError } = query;
  const apiErrors = result.ok ? {} : result.fieldErrors;
  return (
    <div className="grid gap-6">
      <FilterForm
        action={ROUTES.adminBookings}
        label="Filter bookings"
        active={Object.values(filters).some(Boolean)}
      >
        <FilterSelect
          name="type"
          label="Type"
          allLabel="All types"
          value={filters.type}
          options={TYPE_OPTIONS}
          error={apiErrors.type}
        />
        <FilterSelect
          name="status"
          label="Status"
          allLabel="All statuses"
          value={filters.status}
          options={STATUS_OPTIONS}
          error={apiErrors.status}
        />
        <FilterDate
          name="from"
          label="Trips from"
          value={filters.from}
          error={apiErrors.from}
        />
        <FilterDate
          name="to"
          label="Trips until"
          value={filters.to}
          error={rangeError ?? apiErrors.to}
        />
      </FilterForm>

      {!result.ok ? (
        <ListFailureNotice
          failure={result}
          retryHref={bookingsHref(apiFilters, page)}
        />
      ) : result.page.items.length === 0 ? (
        <AdminListEmpty
          title="No bookings found"
          page={page}
          filtered={Object.values(apiFilters).some(Boolean)}
          filteredText="No booking matches these filters. Try widening them."
          noneText="There are no bookings yet."
          clearHref={ROUTES.adminBookings}
          firstPageHref={bookingsHref(apiFilters, 1)}
        />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {result.page.total}{' '}
            {result.page.total === 1 ? 'booking' : 'bookings'}, page{' '}
            {result.page.page} of {result.page.totalPages}
          </p>
          <div className="hidden md:block">
            <BookingsTable items={result.page.items} />
          </div>
          <ul className="grid gap-3 md:hidden">
            {result.page.items.map((booking) => (
              <li key={booking.id}>
                <BookingCard booking={booking} />
              </li>
            ))}
          </ul>
          <Pagination
            page={result.page.page}
            totalPages={result.page.totalPages}
            hrefFor={(p) => bookingsHref(apiFilters, p)}
          />
        </>
      )}
    </div>
  );
}

function BookingsTable({ items }: { items: AdminBooking[] }) {
  return (
    <Table>
      <TableCaption className="sr-only">Bookings, newest first</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>Reference</TableHead>
          <TableHead>Type</TableHead>
          <TableHead>User</TableHead>
          <TableHead>Provider</TableHead>
          <TableHead>Summary</TableHead>
          <TableHead>Travel dates</TableHead>
          <TableHead className="text-right">Amount</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Created</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((booking) => (
          <TableRow key={booking.id}>
            <TableCell className="font-mono text-xs">
              {booking.reference ?? '—'}
            </TableCell>
            <TableCell>{BOOKING_TYPE_LABELS[booking.type]}</TableCell>
            <TableCell className="whitespace-normal">
              <span className="block font-medium">{booking.user.name}</span>
              {booking.user.email ? (
                <span className="block text-xs break-all text-muted-foreground">
                  {booking.user.email}
                </span>
              ) : null}
            </TableCell>
            <TableCell className="whitespace-normal">
              {booking.provider.name}
            </TableCell>
            <TableCell className="whitespace-normal">
              {booking.summary}
            </TableCell>
            <TableCell>{bookingTravelDates(booking)}</TableCell>
            <TableCell className="text-right tabular-nums">
              {formatMoney(booking.totalMinor, booking.currency)}
            </TableCell>
            <TableCell>
              <StatusBadge status={booking.status} />
            </TableCell>
            <TableCell>{bookingCreatedDate(booking)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function BookingCard({ booking }: { booking: AdminBooking }) {
  return (
    <Card size="sm">
      <CardContent className="grid gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="grid gap-0.5">
            <span className="font-mono text-xs">
              {booking.reference ?? '—'}
            </span>
            <span className="font-medium">{booking.summary}</span>
          </div>
          <StatusBadge status={booking.status} />
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Type</dt>
          <dd>{BOOKING_TYPE_LABELS[booking.type]}</dd>
          <dt className="text-muted-foreground">User</dt>
          <dd className="break-words">
            {booking.user.name}
            {booking.user.email ? (
              <span className="block text-xs break-all text-muted-foreground">
                {booking.user.email}
              </span>
            ) : null}
          </dd>
          <dt className="text-muted-foreground">Provider</dt>
          <dd>{booking.provider.name}</dd>
          <dt className="text-muted-foreground">Travel</dt>
          <dd>{bookingTravelDates(booking)}</dd>
          <dt className="text-muted-foreground">Amount</dt>
          <dd className="tabular-nums">
            {formatMoney(booking.totalMinor, booking.currency)}
          </dd>
          <dt className="text-muted-foreground">Created</dt>
          <dd>{bookingCreatedDate(booking)}</dd>
        </dl>
      </CardContent>
    </Card>
  );
}
