'use client';

import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { describeApiError } from '@/shared/api/describe-error';
import { isApiError } from '@/shared/api/errors';
import { todayIn } from '@/shared/lib/dates';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { DateRangeFields } from '@/shared/ui/date-range-fields';
import { FormAlert } from '@/shared/ui/form-alert';
import { Spinner } from '@/shared/ui/spinner';
import {
  addRoomRanges,
  blockRoomNights,
  deleteRoom,
  unblockRoomNights,
  updateRoom,
} from '../api/mutations';
import {
  defaultRange,
  MAX_RANGE_NIGHTS,
  type BookableRange,
  toRange,
  validateRange,
  type RangeErrors,
} from '../model/rooms';

type Room = { id: string; number: string; isActive: boolean };

const sentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);

/**
 * What to tell the moderator when a room change fails. A 409 here is a rule the room broke (an
 * overlap, a booked night, a past reservation): the API's own reason is the answer, without the
 * generic "refresh" hint. Anything else gets the shared wording and recovery hint (GEN-16).
 */
export function roomActionMessage(error: unknown): string {
  if (isApiError(error) && error.status === 409) return sentence(error.message);
  const d = describeApiError(error);
  return d.hint ? `${sentence(d.message)} ${d.hint}` : sentence(d.message);
}

/** The API's range errors ("ranges.0.to") on the From / Until inputs; the rest as one message. */
export function rangeProblem(error: unknown): {
  fields: RangeErrors;
  message: string | null;
} {
  const fields: RangeErrors = {};
  if (isApiError(error))
    for (const [key, text] of Object.entries(error.fieldErrors)) {
      if (/\.from$/.test(key)) fields.checkIn ??= text;
      else if (/\.to$/.test(key)) fields.checkOut ??= text;
    }
  return {
    fields,
    message: Object.keys(fields).length ? null : roomActionMessage(error),
  };
}

type Mode = 'add' | 'block' | 'unblock';
const DONE: Record<Mode, string> = {
  add: 'Bookable dates added',
  block: 'Nights blocked',
  unblock: 'Nights unblocked',
};

/**
 * One date range, then an action: HTL-04 add bookable dates, or HTL-06 block / unblock nights. The
 * range is checked before sending (after today, end after start, at most 366 nights). Booked or held
 * nights can't be blocked; the API says which (409) and the message is shown here.
 */
export function RoomDatesForm({
  hotelId,
  room,
  mode,
  onAdded,
}: {
  hotelId: string;
  room: Room;
  mode: 'add' | 'blocks';
  /** HTL-04: told the room's full list of bookable ranges after dates were added. */
  onAdded?: (ranges: BookableRange[]) => void;
}) {
  const router = useRouter();
  const today = todayIn();
  const [range, setRange] = useState(defaultRange(today));
  const [errors, setErrors] = useState<RangeErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<Mode | null>(null);

  async function run(action: Mode, event?: FormEvent) {
    event?.preventDefault();
    const problems = validateRange(range, today);
    setErrors(problems);
    setMessage(null);
    if (Object.keys(problems).length) return;
    setBusy(action);
    try {
      const body = { ranges: [toRange(range)] };
      if (action === 'add') {
        const added = await addRoomRanges(hotelId, room.id, body);
        onAdded?.(added.availability);
      }
      if (action === 'block') await blockRoomNights(hotelId, room.id, body);
      if (action === 'unblock') await unblockRoomNights(hotelId, room.id, body);
      toast.success(DONE[action]);
      router.refresh();
    } catch (error) {
      const problem = rangeProblem(error);
      setErrors(problem.fields);
      setMessage(problem.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <form
      onSubmit={(e) => run(mode === 'add' ? 'add' : 'block', e)}
      noValidate
      className="grid gap-4"
    >
      <FormAlert message={message} />
      <DateRangeFields
        value={range}
        onChange={setRange}
        errors={errors}
        minStart={mode === 'add' ? today : undefined}
        maxNights={MAX_RANGE_NIGHTS}
        startLabel="First night"
        endLabel="Until (not included)"
        startName={`${mode}-from`}
        endName={`${mode}-to`}
      />
      <div className="flex flex-wrap gap-2">
        {mode === 'add' ? (
          <Button type="submit" disabled={busy !== null}>
            {busy === 'add' ? <Spinner /> : null}
            Add bookable dates
          </Button>
        ) : (
          <>
            <Button type="submit" variant="secondary" disabled={busy !== null}>
              {busy === 'block' ? <Spinner /> : null}
              Block these nights
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy !== null}
              onClick={() => run('unblock')}
            >
              {busy === 'unblock' ? <Spinner /> : null}
              Unblock these nights
            </Button>
          </>
        )}
      </div>
    </form>
  );
}

/**
 * HTL-06: deactivate or reactivate, and delete. Both ask first (GEN-03). The API refuses to
 * deactivate a room with booked or held nights ahead, or to delete one that was ever reserved (409);
 * the dialog shows its explanation.
 */
export function RoomStatusActions({
  hotelId,
  room,
  roomsHref,
}: {
  hotelId: string;
  room: Room;
  roomsHref: string;
}) {
  const router = useRouter();
  // A room that was ever reserved keeps its history (409): say so plainly, without API field names.
  const explain = (error: unknown, deleting = false) =>
    new Error(
      deleting && isApiError(error) && error.status === 409
        ? `Room ${room.number} has been reserved before, so it can't be deleted. Deactivate it instead.`
        : roomActionMessage(error),
    );

  return (
    <div className="flex flex-wrap gap-2">
      <ConfirmDialog
        trigger={
          <Button type="button" variant="outline">
            {room.isActive ? 'Deactivate room' : 'Reactivate room'}
          </Button>
        }
        title={
          room.isActive
            ? `Deactivate room ${room.number}?`
            : `Reactivate room ${room.number}?`
        }
        description={
          room.isActive
            ? 'Travellers will no longer find or book it. Past reservations are kept. You can reactivate it later.'
            : 'Travellers can find and book it again for its bookable dates.'
        }
        confirmLabel={room.isActive ? 'Deactivate' : 'Reactivate'}
        onConfirm={async () => {
          try {
            await updateRoom(hotelId, room.id, { isActive: !room.isActive });
          } catch (error) {
            throw explain(error);
          }
          toast.success(
            room.isActive ? 'Room deactivated' : 'Room reactivated',
          );
          router.refresh();
        }}
      />
      <ConfirmDialog
        trigger={
          <Button type="button" variant="destructive">
            Delete room
          </Button>
        }
        title={`Delete room ${room.number}?`}
        description="The room and its blocked nights are removed for good. A room that was ever reserved can't be deleted; deactivate it instead."
        confirmLabel="Delete room"
        destructive
        onConfirm={async () => {
          try {
            await deleteRoom(hotelId, room.id);
          } catch (error) {
            throw explain(error, true);
          }
          toast.success(`Room ${room.number} deleted`);
          router.push(roomsHref as Route);
        }}
      />
    </div>
  );
}
