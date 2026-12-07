'use client';

import Link from 'next/link';
import { createContext, use, useState, type ReactNode } from 'react';
import { formatMoney } from '@/shared/lib/format';
import { Button, buttonVariants } from '@/shared/ui/button';
import { Checkbox } from '@/shared/ui/checkbox';
import {
  capacity,
  checkoutQuery,
  MAX_ROOMS,
  type PickedRoom,
  type Stay,
} from '../model/selection';

type Selection = {
  picked: PickedRoom[];
  toggle: (room: PickedRoom) => void;
  clear: () => void;
};

const SelectionContext = createContext<Selection | null>(null);

function useSelection(): Selection {
  const selection = use(SelectionContext);
  if (!selection)
    throw new Error('Room picker parts must sit inside <RoomSelection>.');
  return selection;
}

/**
 * Holds the rooms picked for one stay (HTL-15). It sits outside the paged room list, so picks
 * survive moving between pages of rooms; the page keys it by the stay, so new dates start empty.
 */
export function RoomSelection({ children }: { children: ReactNode }) {
  const [picked, setPicked] = useState<PickedRoom[]>([]);
  const toggle = (room: PickedRoom) =>
    setPicked((current) =>
      current.some((r) => r.id === room.id)
        ? current.filter((r) => r.id !== room.id)
        : current.length < MAX_ROOMS
          ? [...current, room]
          : current,
    );
  return (
    <SelectionContext value={{ picked, toggle, clear: () => setPicked([]) }}>
      {children}
    </SelectionContext>
  );
}

/** The pick control on one free room; disabled once the most rooms per booking are picked. */
export function RoomToggle({ room }: { room: PickedRoom }) {
  const { picked, toggle } = useSelection();
  const checked = picked.some((r) => r.id === room.id);
  const full = !checked && picked.length >= MAX_ROOMS;
  const id = `pick-${room.id}`;
  return (
    <div className="flex items-center gap-2">
      <Checkbox
        id={id}
        aria-label={`Choose room ${room.number}`}
        checked={checked}
        disabled={full}
        onCheckedChange={() => toggle(room)}
      />
      <label htmlFor={id} aria-hidden="true" className="text-sm font-medium">
        {checked ? 'Chosen' : 'Choose'}
      </label>
    </div>
  );
}

type SelectionBarProps = { hotelId: string; stay: Stay; currency: string };

/** What is picked, its total for the stay, and the way on to checkout (HTL-16). */
export function SelectionBar({ hotelId, stay, currency }: SelectionBarProps) {
  const { picked, clear } = useSelection();
  if (picked.length === 0)
    return (
      <p className="text-sm text-muted-foreground">
        Choose one or more rooms (up to {MAX_ROOMS}) to continue to checkout.
      </p>
    );
  const total = picked.reduce((sum, r) => sum + r.stayTotalMinor, 0);
  const sleeps = capacity(picked);
  // Every searched guest needs a bed: checkout gets the full count, so it can't go on short.
  const tooSmall = sleeps < stay.guests;
  return (
    <div
      role="region"
      aria-label="Your rooms"
      className="sticky bottom-4 z-10 grid gap-3 rounded-xl border bg-card p-4 text-card-foreground shadow-md sm:flex sm:items-center sm:justify-between"
    >
      <div className="grid gap-1" aria-live="polite">
        <p className="font-medium">
          {picked.length} room{picked.length === 1 ? '' : 's'} chosen ·{' '}
          {formatMoney(total, currency)} for the stay
        </p>
        <p className="text-sm text-muted-foreground">
          Rooms {picked.map((r) => r.number).join(', ')} · sleep {sleeps}
          {picked.length >= MAX_ROOMS ? ` · at most ${MAX_ROOMS} rooms` : ''}
        </p>
        {tooSmall ? (
          <p id="rooms-too-small" className="text-sm text-destructive">
            These rooms sleep {sleeps}, but you searched for {stay.guests}{' '}
            guests. Choose more or larger rooms, or change the guests above.
          </p>
        ) : null}
      </div>
      <div className="flex gap-2">
        <Button type="button" variant="ghost" onClick={clear}>
          Clear
        </Button>
        {tooSmall ? (
          <Button type="button" disabled aria-describedby="rooms-too-small">
            Continue to checkout
          </Button>
        ) : (
          <Link
            href={`/checkout/hotel?${checkoutQuery(hotelId, stay, picked)}`}
            className={buttonVariants()}
          >
            Continue to checkout
          </Link>
        )}
      </div>
    </div>
  );
}
