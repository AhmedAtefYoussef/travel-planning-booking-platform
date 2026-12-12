'use client';

import { useCallback, useEffect, useState } from 'react';
import { describeApiError } from '@/shared/api/describe-error';
import { Button } from '@/shared/ui/button';
import { FormAlert } from '@/shared/ui/form-alert';
import { getSeatMap, selectSeat } from '../api/bookings-api';
import { seatRows, seatState, seatablePassengers } from '../model/seats';
import type { FlightBookingDetails, SeatMap } from '../model/types';

/**
 * FLT-28 seat selection: pick a segment and a passenger, then click a free seat. The API is the
 * authority (a seat someone else just took answers 409 and the map is reloaded).
 */
export function SeatPicker({ booking }: { booking: FlightBookingDetails }) {
  const people = seatablePassengers(booking.passengers);
  const [segment, setSegment] = useState(0);
  const [who, setWho] = useState(people[0]?.index ?? 0);
  const [map, setMap] = useState<SeatMap | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setMap(await getSeatMap(booking.id, segment));
    } catch (e) {
      setError(describeApiError(e).message);
    }
  }, [booking.id, segment]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the map for the chosen segment
    void load();
  }, [load]);

  async function pick(seat: string) {
    setBusy(true);
    setError(null);
    try {
      setMap(
        await selectSeat(booking.id, {
          segmentIndex: segment,
          passengerIndex: who,
          seat,
        }),
      );
    } catch (e) {
      setError(describeApiError(e).message);
      await load();
    } finally {
      setBusy(false);
    }
  }

  if (people.length === 0) return null;
  return (
    <section aria-labelledby="seats-heading" className="grid gap-3">
      <h2 id="seats-heading" className="text-lg font-medium">
        Choose your seats
      </h2>
      <div className="flex flex-wrap gap-2">
        {booking.segments.map((_, i) => (
          <Button
            key={i}
            type="button"
            size="sm"
            variant={i === segment ? 'default' : 'outline'}
            aria-pressed={i === segment}
            onClick={() => setSegment(i)}
          >
            {i === 0 ? 'Outbound' : 'Return'}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {people.map(({ passenger, index }) => {
          const seat = map?.mine.find((m) => m.passengerIndex === index)?.seat;
          return (
            <Button
              key={index}
              type="button"
              size="sm"
              variant={index === who ? 'default' : 'outline'}
              aria-pressed={index === who}
              onClick={() => setWho(index)}
            >
              {passenger.firstName} {passenger.lastName}
              {seat ? `: ${seat}` : ''}
            </Button>
          );
        })}
      </div>
      <FormAlert message={error} />
      {map ? (
        <div role="group" aria-label="Seat map" className="grid gap-1">
          {seatRows(map.totalSeats).map(({ row, seats }) => (
            <div key={row} className="flex items-center gap-1">
              <span className="w-8 text-xs text-muted-foreground">{row}</span>
              {seats.map(({ label, letter }) => {
                const state = seatState(map, label, who);
                return (
                  <Button
                    key={label}
                    type="button"
                    size="sm"
                    className="w-9 px-0"
                    variant={
                      state === 'mine'
                        ? 'default'
                        : state === 'free'
                          ? 'outline'
                          : 'secondary'
                    }
                    disabled={
                      busy || state === 'taken' || state === 'yours-elsewhere'
                    }
                    aria-label={`Seat ${label}, ${state === 'free' ? 'free' : state === 'mine' ? 'selected' : 'taken'}`}
                    aria-pressed={state === 'mine'}
                    onClick={() => void pick(label)}
                  >
                    {letter}
                  </Button>
                );
              })}
            </div>
          ))}
        </div>
      ) : (
        <p role="status">Loading the seat map…</p>
      )}
    </section>
  );
}
