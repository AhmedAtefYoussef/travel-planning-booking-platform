import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import type { Page } from '@/shared/api/types';
import { cn } from '@/shared/lib/utils';
import { Button, buttonVariants } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { Input } from '@/shared/ui/input';
import { NativeSelect } from '@/shared/ui/native-select';
import { Pagination } from '@/shared/ui/pagination';
import type { RoomCalendar as Rooms } from '../api/dashboard.server';
import {
  calendarHref,
  NIGHT_STATUS,
  nightDescription,
  shiftWindow,
  WINDOW_DAYS,
  type CalendarWindow,
  type NightStatus,
} from '../model/calendar';

type RoomCalendarProps = {
  base: string;
  window: CalendarWindow;
  rooms: Page<Rooms>;
};

const weekday = new Intl.DateTimeFormat('en', {
  weekday: 'short',
  timeZone: 'UTC',
});
const dayMonth = new Intl.DateTimeFormat('en', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const asUtc = (ymd: string) => new Date(`${ymd}T00:00:00Z`);

/**
 * HTL-08: every room's status for each night of the window, 10 rooms per page (GEN-05). The window
 * is a plain GET form, so it works before any script loads. Each cell carries a letter and a full
 * description as well as a colour (GEN-17). Only the grid scrolls sideways on a narrow screen.
 */
export function RoomCalendar({ base, window, rooms }: RoomCalendarProps) {
  const dates = rooms.items[0]?.nights.map((n) => n.date) ?? [];
  const prev = shiftWindow(window, -1);
  const next = shiftWindow(window, 1);
  return (
    <div className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <form
          method="get"
          action={base}
          aria-label="Calendar dates"
          className="flex flex-wrap items-end gap-3"
        >
          <label className="grid gap-1 text-sm font-medium">
            From
            <Input
              type="date"
              name="from"
              defaultValue={window.from}
              className="w-auto"
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Show
            <NativeSelect
              name="days"
              defaultValue={String(window.days)}
              className="w-auto"
            >
              {WINDOW_DAYS.map((d) => (
                <option key={d} value={d}>
                  {d} nights
                </option>
              ))}
            </NativeSelect>
          </label>
          <Button type="submit" variant="secondary">
            Show
          </Button>
        </form>
        <div className="flex gap-2">
          <Link
            href={calendarHref(base, prev) as Route}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            <ChevronLeft aria-hidden="true" />
            Previous {window.days} nights
          </Link>
          <Link
            href={calendarHref(base, next) as Route}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            Next {window.days} nights
            <ChevronRight aria-hidden="true" />
          </Link>
        </div>
      </div>

      <ul
        aria-label="Legend"
        className="flex flex-wrap gap-x-4 gap-y-1 text-sm"
      >
        {(Object.keys(NIGHT_STATUS) as NightStatus[]).map((s) => (
          <li key={s} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={cn(
                'inline-flex size-5 items-center justify-center rounded text-xs font-semibold',
                NIGHT_STATUS[s].tone,
              )}
            >
              {NIGHT_STATUS[s].short}
            </span>
            {NIGHT_STATUS[s].label}
          </li>
        ))}
      </ul>

      {rooms.total === 0 ? (
        <EmptyState
          title="No rooms yet"
          description="Rooms you add appear here with their status for each night."
        />
      ) : (
        <div className="max-w-full min-w-0 overflow-x-auto rounded-xl border bg-card">
          <table className="w-max min-w-full border-collapse text-sm">
            <caption className="sr-only">
              Room status per night from {window.from}, {window.days} nights
            </caption>
            <thead>
              <tr>
                <th
                  scope="col"
                  className="sticky left-0 z-10 bg-card px-3 py-2 text-left font-medium"
                >
                  Room
                </th>
                {dates.map((d) => (
                  <th
                    key={d}
                    scope="col"
                    className="px-1 py-2 text-center text-xs font-medium whitespace-nowrap text-muted-foreground"
                  >
                    <span className="block">{weekday.format(asUtc(d))}</span>
                    <span className="block text-foreground">
                      {dayMonth.format(asUtc(d))}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rooms.items.map((room) => (
                <tr key={room.roomId} className="border-t">
                  <th
                    scope="row"
                    className="sticky left-0 z-10 bg-card px-3 py-2 text-left font-normal whitespace-nowrap"
                  >
                    <span className="font-medium">Room {room.number}</span>
                    <span className="block text-xs text-muted-foreground">
                      {room.type}
                      {room.isActive ? '' : ' · inactive'}
                    </span>
                  </th>
                  {room.nights.map((night) => {
                    const status = NIGHT_STATUS[night.status as NightStatus];
                    const text = nightDescription({
                      ...night,
                      status: night.status as NightStatus,
                    });
                    return (
                      <td key={night.date} className="p-0.5">
                        <span
                          title={text}
                          className={cn(
                            // relative: keeps the sr-only text inside the scroll box, so only the grid scrolls
                            'relative flex min-w-9 flex-col items-center justify-center rounded text-xs font-semibold',
                            night.reference ? 'min-h-10 px-1 py-0.5' : 'h-8',
                            status.tone,
                          )}
                        >
                          <span aria-hidden="true">{status.short}</span>
                          {night.reference ? (
                            <span
                              aria-hidden="true"
                              className="text-[10px] leading-none font-normal whitespace-nowrap"
                            >
                              {night.reference}
                            </span>
                          ) : null}
                          <span className="sr-only">{text}</span>
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pagination
        page={rooms.page}
        totalPages={rooms.totalPages}
        hrefFor={(p) => calendarHref(base, window, p)}
      />
    </div>
  );
}
