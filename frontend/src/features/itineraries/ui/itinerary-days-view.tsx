import type { CSSProperties, ReactNode, Ref } from 'react';
import { CalendarRange, Clock, MapPin } from 'lucide-react';
import { formatCalendarDate, formatMoney } from '@/shared/lib/format';
import { cn } from '@/shared/lib/utils';
import { EmptyState } from '@/shared/ui/empty-state';
import {
  cityLabel,
  dayRangeLabel,
  daysByGroup,
  pluralDays,
  type Activity,
  type CityGroup,
  type Itinerary,
  type ItineraryDay,
} from '../model/days';
import { MoneyList } from './money-list';
import type { ConvertedSubtotal } from '../model/group-totals';

/**
 * Read-only day-by-day view (ITN-03 detail, ITN-21 public detail): consecutive days in one city are
 * drawn as a group with its day count and budget subtotal (ITN-09), then each day with its derived
 * date, notes and activities. Server-safe; the editor (FE-11) composes the same pieces.
 */
export function ItineraryDaysView({
  itinerary,
  emptyAction,
}: {
  itinerary: Pick<Itinerary, 'days' | 'cityGroups'>;
  emptyAction?: ReactNode;
}) {
  if (itinerary.days.length === 0)
    return (
      <EmptyState
        icon={CalendarRange}
        title="No days planned yet"
        description="Days appear here in order, each with its city, date and activities."
        action={emptyAction}
      />
    );

  return (
    <div className="grid gap-6">
      {daysByGroup(itinerary).map(({ group, index, days }) => (
        <CityGroupSection key={`${index}-${group.cityId}`} group={group}>
          {days.map((day) => (
            <DayCard key={day.id} day={day} />
          ))}
        </CityGroupSection>
      ))}
    </div>
  );
}

/** ITN-09: one band per run of consecutive days in the same city, with its day count and subtotal. */
export function CityGroupSection({
  group,
  actions,
  children,
  pending,
  converted,
}: {
  group: CityGroup;
  actions?: ReactNode;
  children: ReactNode;
  /** True while a change is being saved: the subtotal is recalculated by the API. */
  pending?: boolean;
  /** ITN-18: the subtotal in the preferred currency; without it the per-currency amounts show. */
  converted?: ConvertedSubtotal;
}) {
  return (
    <section
      aria-label={`${cityLabel(group)}, ${dayRangeLabel(group)}`}
      className="grid gap-3 rounded-xl border bg-muted/30 p-3 sm:p-4"
    >
      <CityGroupHeader
        group={group}
        actions={actions}
        pending={pending}
        converted={converted}
      />
      <ol className="grid gap-3">{children}</ol>
    </section>
  );
}

/** ITN-09: a city group's name, day range, dates and budget subtotal (shared with the editor). */
export function CityGroupHeader({
  group,
  actions,
  pending,
  converted,
}: {
  group: CityGroup;
  actions?: ReactNode;
  pending?: boolean;
  converted?: ConvertedSubtotal;
}) {
  return (
    <header className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
      <div className="grid min-w-0 gap-0.5">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <MapPin aria-hidden="true" className="size-4 text-muted-foreground" />
          {cityLabel(group)}
        </h2>
        <p className="text-sm text-muted-foreground">
          {dayRangeLabel(group)} · {pluralDays(group.dayCount)} ·{' '}
          {formatCalendarDate(group.startDate)}
          {group.endDate !== group.startDate
            ? ` – ${formatCalendarDate(group.endDate)}`
            : ''}
        </p>
        <p className="text-sm">
          <span className="text-muted-foreground">Subtotal: </span>
          {converted && group.subtotals.length > 0 ? (
            <>
              <span>
                {formatMoney(converted.amountMinor, converted.currency)}
              </span>
              {converted.rateDate ? (
                <span className="text-muted-foreground">
                  {' '}
                  · rates of {converted.rateDate}
                </span>
              ) : null}
            </>
          ) : (
            <MoneyList
              amounts={group.subtotals}
              empty={pending ? 'Recalculating…' : undefined}
            />
          )}
        </p>
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </header>
  );
}

/** One day: number, derived date, notes and its activities. `actions` and `children` let the editor add controls. */
export function DayCard({
  day,
  actions,
  children,
  activityActions,
  handle,
  ref,
  style,
  className,
}: {
  day: ItineraryDay;
  actions?: ReactNode;
  children?: ReactNode;
  activityActions?: (activity: Activity) => ReactNode;
  /** A drag handle shown before the day title (ITN-08 editor). */
  handle?: ReactNode;
  ref?: Ref<HTMLLIElement>;
  style?: CSSProperties;
  className?: string;
}) {
  return (
    <li
      ref={ref}
      style={style}
      className={cn(
        'grid gap-3 rounded-lg border bg-card p-3 text-card-foreground sm:p-4',
        className,
      )}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-2">
          {handle}
          <div className="grid min-w-0 gap-0.5">
            <h3 className="font-medium">
              Day {day.dayNumber}
              <span className="font-normal text-muted-foreground">
                {' '}
                · {formatCalendarDate(day.date)}
              </span>
            </h3>
            {day.notes ? (
              <p className="text-sm wrap-anywhere whitespace-pre-line text-muted-foreground">
                {day.notes}
              </p>
            ) : null}
          </div>
        </div>
        {actions ? <div className="flex flex-wrap gap-1">{actions}</div> : null}
      </div>
      {day.activities.length > 0 ? (
        <ul className="grid gap-2">
          {day.activities.map((a) => (
            <ActivityItem
              key={a.id}
              activity={a}
              actions={activityActions?.(a)}
            />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          No activities for this day yet.
        </p>
      )}
      {children}
    </li>
  );
}

/** ITN-10 / ITN-12: an activity with its optional time and cost, and its images. */
export function ActivityItem({
  activity,
  actions,
}: {
  activity: Activity;
  actions?: ReactNode;
}) {
  return (
    <li className="grid gap-2 rounded-md border-l-2 border-primary/40 pl-3">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
        <div className="grid min-w-0 gap-0.5">
          <p className="flex flex-wrap items-center gap-x-2 text-sm font-medium wrap-anywhere">
            {activity.time ? (
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <Clock aria-hidden="true" className="size-3.5" />
                {activity.time}
              </span>
            ) : null}
            {activity.name}
          </p>
          <p className="text-sm wrap-anywhere whitespace-pre-line text-muted-foreground">
            {activity.description}
          </p>
          {activity.costMinor !== null && activity.currency ? (
            <p className="text-sm">
              {formatMoney(activity.costMinor, activity.currency)}
            </p>
          ) : null}
        </div>
        {actions ? <div className="flex flex-wrap gap-1">{actions}</div> : null}
      </div>
      {activity.images.length > 0 ? (
        <ul
          className="flex flex-wrap gap-2"
          aria-label={`Photos of ${activity.name}`}
        >
          {activity.images.map((src, i) => (
            <li key={src}>
              {/* Uploads are served by the API at /uploads (proxied by next.config.ts). */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                alt={`${activity.name}, photo ${i + 1}`}
                loading="lazy"
                className="size-20 rounded-md object-cover sm:size-24"
              />
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}
