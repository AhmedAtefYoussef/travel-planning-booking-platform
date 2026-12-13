'use client';

import type { ReactNode } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  Image as ImageIcon,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { formatCalendarDate } from '@/shared/lib/format';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { cityLabel, type Activity, type ItineraryDay } from '../model/days';
import { DayCard } from './itinerary-days-view';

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

/**
 * One day in the day editor (ITN-05, ITN-07, ITN-08): a drag handle, Move up/down, Edit and Delete
 * (with confirmation), plus the day's activity buttons.
 */
export function SortableDay({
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

  return (
    <DayCard
      day={day}
      ref={setNodeRef}
      activityActions={(activity) => (
        <ActivityButtons
          activity={activity}
          onPhotos={() => onActivityPhotos(activity)}
          onEdit={() => onEditActivity(activity)}
          onDelete={() => onDeleteActivity(activity)}
        />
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
        <DayButtons
          day={day}
          disabled={disabled}
          isFirst={isFirst}
          isLast={isLast}
          onMove={onMove}
          onEdit={onEdit}
          onDelete={onDelete}
        />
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

/** A destructive icon button that opens a confirmation dialog. */
function DeleteButton({
  label,
  disabled,
  title,
  description,
  confirmLabel,
  onConfirm,
}: {
  label: string;
  disabled?: boolean;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}) {
  return (
    <ConfirmDialog
      trigger={
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          disabled={disabled}
          className="text-destructive hover:text-destructive"
        >
          <Trash2 aria-hidden="true" />
        </Button>
      }
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      destructive
      onConfirm={onConfirm}
    />
  );
}

/** Photos, Edit and Delete for one activity (ITN-10). */
function ActivityButtons({
  activity,
  onPhotos,
  onEdit,
  onDelete,
}: {
  activity: Activity;
  onPhotos: () => void;
  onEdit: () => void;
  onDelete: () => Promise<void>;
}) {
  return (
    <>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Photos of ${activity.name}`}
        onClick={onPhotos}
      >
        <ImageIcon aria-hidden="true" />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Edit ${activity.name}`}
        onClick={onEdit}
      >
        <Pencil aria-hidden="true" />
      </Button>
      <DeleteButton
        label={`Delete ${activity.name}`}
        title={`Delete “${activity.name}”?`}
        description={`The activity${
          activity.images.length > 0 ? ' and its photos are' : ' is'
        } deleted for good, and the day's budget total is recalculated.`}
        confirmLabel="Delete activity"
        onConfirm={onDelete}
      />
    </>
  );
}

/** Move up, Move down, Edit and Delete for one day; moves stop at the ends of the list (ITN-08). */
function DayButtons({
  day,
  disabled,
  isFirst,
  isLast,
  onMove,
  onEdit,
  onDelete,
}: Pick<
  SortableDayProps,
  'day' | 'disabled' | 'isFirst' | 'isLast' | 'onMove' | 'onEdit' | 'onDelete'
>) {
  const name = `Day ${day.dayNumber}`;
  const activities = day.activities.length;
  // "and its 2 activities are" / "and its 1 activity are" / "is" when the day is empty.
  const consequence =
    activities > 0
      ? ` and its ${activities} ${activities === 1 ? 'activity are' : 'activities are'}`
      : ' is';
  return (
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
      <DeleteButton
        label={`Delete ${name}`}
        disabled={disabled}
        title={`Delete ${name}?`}
        description={`${name} in ${cityLabel(day)} (${formatCalendarDate(day.date)})${consequence} deleted for good. Later days move up one place, and their dates and budget totals are recalculated.`}
        confirmLabel="Delete day"
        onConfirm={onDelete}
      />
    </>
  );
}
