'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useState } from 'react';
import { closestCenter, DndContext, type DragEndEvent } from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { BedDouble, CalendarPlus, Plane, Plus } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import type { Currency } from '../model/activity-form';
import {
  MAX_DAYS,
  moveByStep,
  moveForDrop,
  type City,
} from '../model/day-plan';
import { daysByGroup, type Itinerary, type ItineraryDay } from '../model/days';
import { groupKey } from '../model/group-totals';
import {
  itineraryFlightsHref,
  itineraryHotelsHref,
} from '../model/itinerary-search';
import { ActivityDialog, type ActivityDialogState } from './activity-dialog';
import { AddDayDialog, EditDayDialog } from './day-dialogs';
import { CityGroupSection } from './itinerary-days-view';
import { SortableDay } from './sortable-day';
import { useDayPlanner } from './use-day-planner';
import { useDayReorder } from './use-day-reorder';

type DayPlannerProps = {
  itinerary: Itinerary;
  cities: readonly City[];
  /** Set when the city list failed to load: the day dialog says so and offers "Try again". */
  citiesError?: string | null;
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
 * (ITN-08). State and API calls live in `useDayPlanner`; every change returns the whole itinerary
 * from the API, so numbers, dates, groups and subtotals always come from it (GEN-13).
 */
export function DayPlanner({
  itinerary,
  cities,
  citiesError = null,
  countryNames,
  countryCurrency,
  currencies,
  currenciesError = null,
}: DayPlannerProps) {
  const planner = useDayPlanner({
    itinerary,
    cities,
    countryCurrency,
    currencies,
  });
  const { plan, ordered, ids, atLimit, moving } = planner;
  const { dndId, sensors, announcements } = useDayReorder(ordered);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<ItineraryDay | null>(null);
  const [activityDialog, setActivityDialog] =
    useState<ActivityDialogState>(null);

  const onDragEnd = ({ active, over }: DragEndEvent) =>
    planner.move(
      moveForDrop(ids, String(active.id), over ? String(over.id) : null),
    );

  const addButton = (
    <Button onClick={() => setAdding(true)} disabled={atLimit}>
      <Plus aria-hidden="true" />
      Add day
    </Button>
  );
  const dayFormContext = {
    itinerary: plan,
    cities,
    citiesError,
    countryNames,
    onRetryCities: planner.refreshPage,
    onAccept: planner.accept,
  };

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
                  converted={planner.converted?.get(groupKey(group))}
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
                      onMove={(step) =>
                        planner.move(moveByStep(ids, day.id, step))
                      }
                      onEdit={() => setEditing(day)}
                      onAddActivity={() =>
                        setActivityDialog({
                          kind: 'add',
                          day,
                          currency: planner.currencyFor(day),
                        })
                      }
                      onEditActivity={(activity) =>
                        setActivityDialog({
                          kind: 'edit',
                          activity,
                          currency: planner.currencyFor(day),
                        })
                      }
                      onActivityPhotos={(activity) =>
                        setActivityDialog({ kind: 'photos', activity })
                      }
                      onDeleteActivity={planner.removeActivity}
                      onDelete={() => planner.removeDay(day)}
                    />
                  ))}
                </CityGroupSection>
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      <AddDayDialog
        {...dayFormContext}
        open={adding}
        onOpenChange={setAdding}
        dayCount={ordered.length}
        lastCityId={ordered.at(-1)?.cityId}
      />
      <EditDayDialog
        {...dayFormContext}
        day={editing}
        onClose={() => setEditing(null)}
      />
      <ActivityDialog
        itineraryId={plan.id}
        state={activityDialog}
        currencies={currencies}
        currenciesError={currenciesError}
        onClose={() => setActivityDialog(null)}
        onSaved={planner.reload}
        onActivityChange={(activity) =>
          setActivityDialog((current) =>
            current?.kind === 'photos' ? { kind: 'photos', activity } : current,
          )
        }
      />
    </section>
  );
}
