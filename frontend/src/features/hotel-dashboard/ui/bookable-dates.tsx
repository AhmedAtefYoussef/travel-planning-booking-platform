'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { addDays, nightsBetween, todayIn } from '@/shared/lib/dates';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { DateRangeFields } from '@/shared/ui/date-range-fields';
import { FormAlert } from '@/shared/ui/form-alert';
import { Spinner } from '@/shared/ui/spinner';
import { readRoomRanges, replaceRoomRanges } from '../api/mutations';
import {
  MAX_RANGE_NIGHTS,
  overlapProblem,
  toRange,
  upcomingRanges,
  validateRange,
  type BookableRange,
  type RangeErrors,
} from '../model/rooms';
import { RoomDatesForm, rangeProblem, roomActionMessage } from './room-actions';

type Room = {
  id: string;
  number: string;
  isActive: boolean;
  details: { beds: number; maxOccupancy: number; priceMinor: number } | null;
};

const nights = (r: BookableRange) => nightsBetween(r.from, r.to);

/**
 * HTL-04 and HTL-05: a room's bookable date ranges. Lists the upcoming ones, lets the moderator
 * change or remove one (PATCH replaces the whole list, so the list is sent with that one change),
 * and add more. The API refuses an overlap or a change that would strand a booked or held night
 * (409, nothing changes); its reason is shown as it is. Ranges that already ended are left out.
 */
export function BookableDates({
  hotelId,
  room,
}: {
  hotelId: string;
  room: Room;
}) {
  const router = useRouter();
  const today = todayIn();
  const [ranges, setRanges] = useState<BookableRange[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState({ checkIn: '', checkOut: '' });
  const [errors, setErrors] = useState<RangeErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const details = room.isActive ? room.details : null;
  const beds = details?.beds;
  const maxOccupancy = details?.maxOccupancy;
  const priceMinor = details?.priceMinor;

  const [attempt, setAttempt] = useState(0);

  // Primitive dependencies: a refresh of the page hands over a new `details` object, not new numbers.
  useEffect(() => {
    if (
      beds === undefined ||
      maxOccupancy === undefined ||
      priceMinor === undefined
    )
      return;
    let ignore = false;
    readRoomRanges(hotelId, room.id, { beds, maxOccupancy, priceMinor })
      .then((all) => {
        if (ignore) return;
        setRanges(upcomingRanges(all, todayIn()));
        setLoadError(null);
      })
      .catch((error: unknown) => {
        if (!ignore) setLoadError(roomActionMessage(error));
      });
    return () => {
      ignore = true;
    };
  }, [hotelId, room.id, beds, maxOccupancy, priceMinor, attempt]);

  /** Sends the whole new list; returns the API's answer or the reason it was refused. */
  async function replace(next: BookableRange[]) {
    const saved = await replaceRoomRanges(hotelId, room.id, { ranges: next });
    setRanges(upcomingRanges(saved.availability, today));
    router.refresh();
  }

  function startEdit(index: number) {
    if (!ranges) return;
    setEditing(index);
    setDraft({ checkIn: ranges[index].from, checkOut: ranges[index].to });
    setErrors({});
    setMessage(null);
  }

  async function saveEdit() {
    if (!ranges || editing === null) return;
    const problems = validateRange(draft, today);
    const next = ranges.map((r, i) => (i === editing ? toRange(draft) : r));
    const overlap = Object.keys(problems).length
      ? null
      : overlapProblem(next, editing);
    if (overlap) problems.checkIn = overlap;
    setErrors(problems);
    setMessage(null);
    if (Object.keys(problems).length) return;
    setSaving(true);
    try {
      await replace(next);
      toast.success('Bookable dates updated');
      setEditing(null);
    } catch (error) {
      const problem = rangeProblem(error);
      setErrors(problem.fields);
      setMessage(problem.message);
    } finally {
      setSaving(false);
    }
  }

  if (!details)
    return (
      <p className="text-sm text-muted-foreground">
        Reactivate the room to see and change its bookable dates.
      </p>
    );

  return (
    <div className="grid gap-4">
      {loadError ? (
        <div className="grid gap-2">
          <FormAlert message={loadError} />
          <Button
            type="button"
            variant="outline"
            className="w-fit"
            onClick={() => {
              setLoadError(null);
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </Button>
        </div>
      ) : ranges === null ? (
        <p
          role="status"
          className="flex items-center gap-2 text-sm text-muted-foreground"
        >
          <Spinner /> Loading bookable dates
        </p>
      ) : (
        <>
          <FormAlert message={editing === null ? message : null} />
          {ranges.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No bookable dates yet, so travellers can&apos;t book this room.
              Add some below.
            </p>
          ) : (
            <ul
              aria-label="Bookable dates"
              className="grid gap-2 rounded-lg border p-2"
            >
              {ranges.map((range, index) => (
                <li
                  key={`${range.from}:${range.to}`}
                  className="grid gap-3 rounded-md px-2 py-1.5"
                >
                  {editing === index ? (
                    <form
                      noValidate
                      className="grid gap-3"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void saveEdit();
                      }}
                    >
                      <FormAlert message={message} />
                      <DateRangeFields
                        value={draft}
                        onChange={setDraft}
                        errors={errors}
                        maxNights={MAX_RANGE_NIGHTS}
                        startLabel="First night"
                        endLabel="Until (not included)"
                        startName="edit-from"
                        endName="edit-to"
                      />
                      <div className="flex flex-wrap gap-2">
                        <Button type="submit" disabled={saving}>
                          {saving ? <Spinner /> : null}
                          Save dates
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          disabled={saving}
                          onClick={() => setEditing(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm">
                        <span className="font-medium">
                          {range.from} to {range.to}
                        </span>{' '}
                        <span className="text-muted-foreground">
                          ({nights(range)} night
                          {nights(range) === 1 ? '' : 's'}, last night{' '}
                          {addDays(range.to, -1)})
                        </span>
                      </p>
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          aria-label={`Change dates ${range.from} to ${range.to}`}
                          disabled={saving}
                          onClick={() => startEdit(index)}
                        >
                          Change
                        </Button>
                        <ConfirmDialog
                          trigger={
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              aria-label={`Remove dates ${range.from} to ${range.to}`}
                            >
                              Remove
                            </Button>
                          }
                          title={`Remove ${range.from} to ${range.to}?`}
                          description={`Travellers can no longer book room ${room.number} on these nights. If any of them is booked or held, nothing changes and you are told which.`}
                          confirmLabel="Remove dates"
                          destructive
                          onConfirm={async () => {
                            try {
                              await replace(
                                ranges.filter((_, i) => i !== index),
                              );
                            } catch (error) {
                              throw new Error(roomActionMessage(error));
                            }
                            toast.success('Bookable dates removed');
                          }}
                        />
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <div className="grid gap-3 border-t pt-4">
        <h3 className="text-sm font-medium">Add bookable dates</h3>
        <p className="text-sm text-muted-foreground">
          They can&apos;t overlap dates the room is already bookable for.
        </p>
        <RoomDatesForm
          hotelId={hotelId}
          room={room}
          mode="add"
          onAdded={(all) => setRanges(upcomingRanges(all, today))}
        />
      </div>
    </div>
  );
}
