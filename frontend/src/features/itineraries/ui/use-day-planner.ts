import { startTransition, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { isApiError } from '@/shared/api/errors';
import {
  deleteActivity,
  deleteDay,
  getItinerary,
  moveDay,
} from '../api/itineraries-api';
import { refreshPublicItinerary } from '../api/public-cache.action';
import type { Currency } from '../model/activity-form';
import {
  MAX_DAYS,
  optimisticMove,
  type City,
  type MoveDayBody,
} from '../model/day-plan';
import type { Activity, Itinerary, ItineraryDay } from '../model/days';
import { errorText, withErrorText } from '../model/error-text';
import { useConvertedSubtotals } from './use-converted-subtotals';

type Options = {
  itinerary: Itinerary;
  cities: readonly City[];
  countryCurrency: Readonly<Record<string, string>>;
  currencies: readonly Currency[];
};

/**
 * State and API calls of the day editor (ITN-05, ITN-07, ITN-08). The API's itinerary replaces the
 * local copy after every change (GEN-13); a move shows the new order at once and rolls back when the
 * API refuses it. A 409 means the itinerary changed elsewhere, so the server-rendered page reloads.
 */
export function useDayPlanner({
  itinerary,
  cities,
  countryCurrency,
  currencies,
}: Options) {
  const router = useRouter();
  const [plan, setPlan] = useState(itinerary);
  const converted = useConvertedSubtotals(plan);
  const [moving, setMoving] = useState(false);

  const ordered = [...plan.days].sort((a, b) => a.dayNumber - b.dayNumber);
  const ids = ordered.map((d) => d.id);
  const atLimit = ordered.length >= MAX_DAYS;

  const refreshPage = () => startTransition(() => router.refresh());

  /** Takes the API's itinerary and refreshes the server-rendered parts (header dates, day count). */
  function accept(next: Itinerary) {
    setPlan(next);
    void refreshPublicItinerary(next.id);
    refreshPage();
  }

  /** Activity changes return only the activity: reload the itinerary for costs and subtotals. */
  async function reload() {
    try {
      setPlan(await getItinerary(plan.id));
      void refreshPublicItinerary(plan.id);
    } catch {
      refreshPage();
    }
  }

  /** The default cost currency for a day: its city's country currency, else the first supported. */
  function currencyFor(day: ItineraryDay): string {
    const country = cities.find((c) => c.cityId === day.cityId)?.countryCode;
    return (
      (country ? countryCurrency[country] : undefined) ??
      currencies[0]?.code ??
      ''
    );
  }

  function reportMoveFailure(e: unknown) {
    if (isApiError(e) && e.status === 409) {
      toast.error(
        'This itinerary was changed elsewhere. Showing the latest version.',
      );
      refreshPage();
      return;
    }
    toast.error(isApiError(e) ? errorText(e) : 'The day could not be moved.');
  }

  /** ITN-08: optimistic reorder, rolled back when the API refuses the move. */
  async function move(change: MoveDayBody | null) {
    if (!change || moving) return;
    const before = plan;
    setPlan(optimisticMove(plan, change));
    setMoving(true);
    try {
      accept(await moveDay(plan.id, change));
    } catch (e) {
      setPlan(before);
      reportMoveFailure(e);
    } finally {
      setMoving(false);
    }
  }

  /** ITN-07: runs inside the confirmation dialog, which shows the thrown message. */
  async function removeDay(day: ItineraryDay) {
    try {
      accept(await deleteDay(plan.id, day.id));
      toast.success(`Day ${day.dayNumber} deleted.`);
    } catch (e) {
      if (isApiError(e) && e.status === 409) refreshPage();
      throw withErrorText(e);
    }
  }

  async function removeActivity(activity: Activity) {
    await deleteActivity(activity.id);
    await reload();
    toast.success(`“${activity.name}” deleted.`);
  }

  return {
    plan,
    converted,
    moving,
    ordered,
    ids,
    atLimit,
    accept,
    reload,
    refreshPage,
    currencyFor,
    move,
    removeDay,
    removeActivity,
  };
}
