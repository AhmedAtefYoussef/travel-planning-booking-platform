import { useId } from 'react';
import {
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { cityLabel, type ItineraryDay } from '../model/days';

/**
 * Drag-and-drop wiring for reordering days (ITN-08): pointer and keyboard sensors plus the screen
 * reader announcements ("Picked up Day 2 (Paris)", "dropped at position 3").
 */
export function useDayReorder(days: readonly ItineraryDay[]) {
  // A stable id keeps dnd-kit's accessibility ids equal on the server and the client (hydration).
  const dndId = useId();
  const sensors = useSensors(
    // A small distance keeps clicks on the handle's neighbours from starting a drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const ids = days.map((d) => d.id);
  const label = (id: unknown) => {
    const day = days.find((d) => d.id === id);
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

  return { dndId, sensors, announcements };
}
