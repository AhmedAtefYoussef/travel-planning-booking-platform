'use client';

import { startTransition, useId, useState } from 'react';
import type { Route } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowDown,
  BedDouble,
  ArrowUp,
  CalendarPlus,
  GripVertical,
  Image as ImageIcon,
  Pencil,
  Plane,
  Plus,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { isApiError } from '@/shared/api/errors';
import { formatCalendarDate } from '@/shared/lib/format';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { EmptyState } from '@/shared/ui/empty-state';
import {
  addDay,
  deleteActivity,
  deleteDay,
  getItinerary,
  moveDay,
  updateDay,
} from '../api/itineraries-api';
import { refreshPublicItinerary } from '../api/public-cache.action';
import type { Currency } from '../model/activity-form';
import {
  EMPTY_DAY_FORM,
  MAX_DAYS,
  moveByStep,
  moveForDrop,
  optimisticMove,
  toAddDayBody,
  toUpdateDayBody,
  type City,
  type MoveDayBody,
} from '../model/day-plan';
import {
  cityLabel,
  daysByGroup,
  type Activity,
  type Itinerary,
  type ItineraryDay,
} from '../model/days';
import { errorText, withErrorText } from '../model/error-text';
import {
  ActivityDialog,
  type ActivityDialogState,
  type ActivityPlace,
} from './activity-dialog';
import {
  itineraryFlightsHref,
  itineraryHotelsHref,
} from '../model/itinerary-search';
import { DayForm } from './day-form';
import { CityGroupSection, DayCard } from './itinerary-days-view';

type DayPlannerProps = {
  itinerary: Itinerary;
  cities: readonly City[];
  /** Set when the city list failed to load: the day dialog says so and offers "Try again". */
  citiesError?: string | null;
  /** City id -> IANA time zone, so an activity's time says whose local time it is (GEN-06). */
  cityZones?: Readonly<Record<string, string>>;
  countryNames: Readonly<Record<string, string>>;
  /** Country code -> its currency, the default currency for a new activity's cost. */
  countryCurrency: Readonly<Record<string, string>>;
  currencies: readonly Currency[];
  /** Set when the currency list failed to load: costs are locked in the activity form. */
  currenciesError?: string | null;
};

/**
 * FE-11 day editor: add days (ITN-05), edit a day's city and notes (ITN-05, ITN-09), delete a day
 * after confirmation (ITN-07, GEN-03) and move days by drag and drop or the Move up/down buttons
 * (ITN-08). Every change returns the whole itinerary from the API, which replaces the local copy, so
 * numbers, dates, groups and subtotals always come from the API (GEN-13). A move shows the new order
 * at once and rolls back if the API refuses it.
 */
export function DayPlanner({
  itinerary,
  cities,
  citiesError = null,
  cityZones = {},
  countryNames,
  countryCurrency,
  currencies,
  currenciesError = null,
}: DayPlannerProps) {
  const router = useRouter();
  // A stable id keeps dnd-kit's accessibility ids equal on the server and the client (hydration).
  const dndId = useId();
  const [plan, setPlan] = useState(itinerary);
  const [moving, setMoving] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<ItineraryDay | null>(null);
  const [activityDialog, setActivityDialog] =
    useState<ActivityDialogState>(null);

  const ordered = [...plan.days].sort((a, b) => a.dayNumber - b.dayNumber);
  const ids = ordered.map((d) => d.id);
  const atLimit = ordered.length >= MAX_DAYS;

  /** Takes the API's itinerary and refreshes the server-rendered parts (header dates, day count). */
  function accept(next: Itinerary) {
    setPlan(next);
    void refreshPublicItinerary(next.id);
    startTransition(() => router.refresh());
  }

  /** Activity changes return only the activity: reload the itinerary for costs and subtotals. */
  async function reload() {
    try {
      setPlan(await getItinerary(plan.id));
      void refreshPublicItinerary(plan.id);
    } catch {
      startTransition(() => router.refresh());
    }
  }

  /** The default cost currency for a day: its city's country currency, else the first supported. */
  function placeFor(day: ItineraryDay): ActivityPlace {
    return {
      cityName: cityLabel(day),
      timeZone: cityZones[day.cityId] ?? null,
    };
  }

  function currencyFor(day: ItineraryDay): string {
    const country = cities.find((c) => c.cityId === day.cityId)?.countryCode;
    return (
      (country ? countryCurrency[country] : undefined) ??
      currencies[0]?.code ??
      ''
    );
  }

  function reportFailure(e: unknown, fallback: string) {
    if (isApiError(e) && e.status === 409) {
      toast.error(
        'This itinerary was changed elsewhere. Showing the latest version.',
      );
      startTransition(() => router.refresh());
      return;
    }
    toast.error(isApiError(e) ? errorText(e) : fallback);
  }

  async function move(change: MoveDayBody | null) {
    if (!change || moving) return;
    const before = plan;
    setPlan(optimisticMove(plan, change));
    setMoving(true);
    try {
      accept(await moveDay(plan.id, change));
    } catch (e) {
      setPlan(before);
      reportFailure(e, 'The day could not be moved.');
    } finally {
      setMoving(false);
    }
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const label = (id: unknown) => {
    const day = ordered.find((d) => d.id === id);
    return day ? `Day ${day.dayNumber} (${cityLabel(day)})` : 'The day';
  };
  const position = (id: unknown) => ids.indexOf(String(id)) + 1;
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${label(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over
        ? `${label(active.id)} is over position ${position(over.id)} of ${ids.length}.`
        : `${label(active.id)} is no longer over a position.`,
    onDragEnd: ({ active, over }) =>
      over
        ? `${label(active.id)} was dropped at position ${position(over.id)}.`
        : `${label(active.id)} was dropped back in place.`,
    onDragCancel: ({ active }) => `Moving ${label(active.id)} was cancelled.`,
  };

  const onDragEnd = ({ active, over }: DragEndEvent) =>
    move(moveForDrop(ids, String(active.id), over ? String(over.id) : null));

  const addButton = (
    <Button onClick={() => setAdding(true)} disabled={atLimit}>
      <Plus aria-hidden="true" />
      Add day
    </Button>
  );

  return (
    <section aria-labelledby="days-heading" className="grid gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="grid gap-0.5">
          <h2 id="days-heading" className="text-xl font-semibold">
            Days
          </h2>
          <p className="text-sm text-muted-foreground">
            {atLimit
              ? `This itinerary has the maximum of ${MAX_DAYS} days.`
              : `${ordered.length} of ${MAX_DAYS} days. Drag a day by its handle, or use the arrows, to change the order.`}
          </p>
        </div>
        {ordered.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href={itineraryFlightsHref(plan.id) as Route}>
                <Plane aria-hidden="true" />
                Find flights
              </Link>
            </Button>
            {addButton}
          </div>
        ) : null}
      </div>

      {ordered.length === 0 ? (
        <EmptyState
          icon={CalendarPlus}
          title="No days planned yet"
          description="Add the first day and choose its city. Each day's date follows from the start date."
          action={addButton}
        />
      ) : (
        <DndContext
          id={dndId}
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={onDragEnd}
          accessibility={{ announcements }}
        >
          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
            <div className="grid gap-6" aria-busy={moving}>
              {daysByGroup(plan).map(({ group, index, days }) => (
                <CityGroupSection
                  key={`${index}-${group.cityId}`}
                  group={group}
                  pending={moving}
                  actions={
                    <Button asChild variant="outline" size="sm">
                      <Link
                        href={
                          itineraryHotelsHref(plan.id, {
                            group: index,
                          }) as Route
                        }
                      >
                        <BedDouble aria-hidden="true" />
                        Find hotels
                      </Link>
                    </Button>
                  }
                >
                  {days.map((day) => (
                    <SortableDay
                      key={day.id}
                      day={day}
                      isFirst={day.dayNumber === 1}
                      isLast={day.dayNumber === ordered.length}
                      disabled={moving}
                      onMove={(step) => move(moveByStep(ids, day.id, step))}
                      onEdit={() => setEditing(day)}
                      onAddActivity={() =>
                        setActivityDialog({
                          kind: 'add',
                          day,
                          currency: currencyFor(day),
                          place: placeFor(day),
                        })
                      }
                      onEditActivity={(activity) =>
                        setActivityDialog({
                          kind: 'edit',
                          activity,
                          currency: currencyFor(day),
                          place: placeFor(day),
                        })
                      }
                      onActivityPhotos={(activity) =>
                        setActivityDialog({ kind: 'photos', activity })
                      }
                      onDeleteActivity={async (activity) => {
                        await deleteActivity(activity.id);
                        await reload();
                        toast.success(`“${activity.name}” deleted.`);
                      }}
                      onDelete={async () => {
                        try {
                          accept(await deleteDay(plan.id, day.id));
                          toast.success(`Day ${day.dayNumber} deleted.`);
                        } catch (e) {
                          if (isApiError(e) && e.status === 409)
                            startTransition(() => router.refresh());
                          throw withErrorText(e);
                        }
                      }}
                    />
                  ))}
                </CityGroupSection>
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add day {ordered.length + 1}</DialogTitle>
            <DialogDescription>
              It is added at the end of the trip. You can move it afterwards.
            </DialogDescription>
          </DialogHeader>
          {adding ? (
            <DayForm
              cities={cities}
              citiesError={citiesError}
              onRetryCities={() => startTransition(() => router.refresh())}
              countryCodes={plan.countries}
              countryNames={countryNames}
              defaultValues={{
                ...EMPTY_DAY_FORM,
                // Most trips stay a while: start from the last day's city.
                cityId: ordered.at(-1)?.cityId ?? '',
              }}
              submitLabel="Add day"
              onCancel={() => setAdding(false)}
              onSubmit={async (values) => {
                const next = await addDay(plan.id, toAddDayBody(values));
                accept(next);
                setAdding(false);
                toast.success(`Day ${next.dayCount} added.`);
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog
        open={editing !== null}
        onOpenChange={(open) => (open ? null : setEditing(null))}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit day {editing?.dayNumber}</DialogTitle>
            <DialogDescription>
              {editing ? formatCalendarDate(editing.date) : null}
            </DialogDescription>
          </DialogHeader>
          {editing ? (
            <DayForm
              cities={cities}
              citiesError={citiesError}
              onRetryCities={() => startTransition(() => router.refresh())}
              countryCodes={plan.countries}
              countryNames={countryNames}
              defaultValues={{ cityId: editing.cityId, notes: editing.notes }}
              currentCity={{ cityId: editing.cityId, name: cityLabel(editing) }}
              submitLabel="Save day"
              onCancel={() => setEditing(null)}
              onSubmit={async (values) => {
                const body = toUpdateDayBody(values, editing);
                if (body) {
                  accept(await updateDay(plan.id, editing.id, body));
                  toast.success(`Day ${editing.dayNumber} saved.`);
                }
                setEditing(null);
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
      <ActivityDialog
        itineraryId={plan.id}
        state={activityDialog}
        currencies={currencies}
        currenciesError={currenciesError}
        onClose={() => setActivityDialog(null)}
        onSaved={reload}
        onActivityChange={(activity) =>
          setActivityDialog((current) =>
            current?.kind === 'photos' ? { kind: 'photos', activity } : current,
          )
        }
      />
    </section>
  );
}

type SortableDayProps = {
  day: ItineraryDay;
  isFirst: boolean;
  isLast: boolean;
  disabled: boolean;
  onMove: (step: -1 | 1) => void;
  onEdit: () => void;
  onDelete: () => Promise<void>;
  onAddActivity: () => void;
  onEditActivity: (activity: Activity) => void;
  onActivityPhotos: (activity: Activity) => void;
  onDeleteActivity: (activity: Activity) => Promise<void>;
};

/** One day in the editor: a drag handle, Move up/down, Edit and Delete (with confirmation). */
function SortableDay({
  day,
  isFirst,
  isLast,
  disabled,
  onMove,
  onEdit,
  onDelete,
  onAddActivity,
  onEditActivity,
  onActivityPhotos,
  onDeleteActivity,
}: SortableDayProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: day.id, disabled });
  const name = `Day ${day.dayNumber}`;
  const activities = day.activities.length;

  return (
    <DayCard
      day={day}
      ref={setNodeRef}
      activityActions={(activity) => (
        <>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Photos of ${activity.name}`}
            onClick={() => onActivityPhotos(activity)}
          >
            <ImageIcon aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Edit ${activity.name}`}
            onClick={() => onEditActivity(activity)}
          >
            <Pencil aria-hidden="true" />
          </Button>
          <ConfirmDialog
            trigger={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Delete ${activity.name}`}
                className="text-destructive hover:text-destructive"
              >
                <Trash2 aria-hidden="true" />
              </Button>
            }
            title={`Delete “${activity.name}”?`}
            description={`The activity${
              activity.images.length > 0 ? ' and its photos are' : ' is'
            } deleted for good, and the day's budget total is recalculated.`}
            confirmLabel="Delete activity"
            destructive
            onConfirm={() => onDeleteActivity(activity)}
          />
        </>
      )}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        isDragging && 'relative z-10 shadow-lg ring-2 ring-ring/40',
      )}
      handle={
        <Button
          variant="ghost"
          size="icon-sm"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Reorder ${name}`}
          className="mt-0.5 cursor-grab touch-none text-muted-foreground active:cursor-grabbing"
        >
          <GripVertical aria-hidden="true" />
        </Button>
      }
      actions={
        <>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Move ${name} up`}
            disabled={disabled || isFirst}
            onClick={() => onMove(-1)}
          >
            <ArrowUp aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Move ${name} down`}
            disabled={disabled || isLast}
            onClick={() => onMove(1)}
          >
            <ArrowDown aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Edit ${name}`}
            disabled={disabled}
            onClick={onEdit}
          >
            <Pencil aria-hidden="true" />
          </Button>
          <ConfirmDialog
            trigger={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Delete ${name}`}
                disabled={disabled}
                className="text-destructive hover:text-destructive"
              >
                <Trash2 aria-hidden="true" />
              </Button>
            }
            title={`Delete ${name}?`}
            description={`${name} in ${cityLabel(day)} (${formatCalendarDate(day.date)})${
              activities > 0
                ? ` and its ${activities} ${activities === 1 ? 'activity are' : 'activities are'}`
                : ' is'
            } deleted for good. Later days move up one place, and their dates and budget totals are recalculated.`}
            confirmLabel="Delete day"
            destructive
            onConfirm={onDelete}
          />
        </>
      }
    >
      <div>
        <Button variant="outline" size="sm" onClick={onAddActivity}>
          <Plus aria-hidden="true" />
          Add activity
        </Button>
      </div>
    </DayCard>
  );
}
