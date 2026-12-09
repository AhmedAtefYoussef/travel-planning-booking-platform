import { BedDouble, Users } from 'lucide-react';
import type { Page } from '@/shared/api/types';
import { formatMoney } from '@/shared/lib/format';
import { EmptyState } from '@/shared/ui/empty-state';
import { Pagination } from '@/shared/ui/pagination';
import type { FreeRoom } from '../api/rooms.server';
import { RoomToggle } from './room-selection';

type FreeRoomsProps = {
  rooms: Page<FreeRoom>;
  currency: string;
  nights: number;
  /** The link for a page of rooms, keeping the rest of this page's URL. */
  hrefFor: (page: number) => string;
};

/** HTL-15 rooms free for every night of the stay, cheapest first, 10 per page (GEN-05). */
export function FreeRooms({
  rooms,
  currency,
  nights,
  hrefFor,
}: FreeRoomsProps) {
  if (rooms.total === 0)
    return (
      <EmptyState
        icon={BedDouble}
        title="No rooms are free for these dates"
        description="Try other dates, or go back to the results for another hotel."
      />
    );
  if (rooms.items.length === 0)
    return (
      <EmptyState
        icon={BedDouble}
        title="This page is past the end of the rooms"
        description={`There ${rooms.totalPages === 1 ? 'is 1 page' : `are ${rooms.totalPages} pages`} of free rooms.`}
      />
    );
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">
        {rooms.total} room{rooms.total === 1 ? '' : 's'} free for all {nights}{' '}
        night{nights === 1 ? '' : 's'}
      </p>
      <ul className="grid gap-3">
        {rooms.items.map((room) => (
          <li
            key={room.id}
            className="grid gap-3 rounded-xl border bg-card p-4 text-card-foreground sm:grid-cols-[1fr_auto_auto] sm:items-center sm:gap-6"
          >
            <div className="grid gap-1">
              <p className="font-semibold">
                Room {room.number} · {room.type}
              </p>
              <p className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
                <span className="flex items-center gap-1">
                  <BedDouble aria-hidden="true" className="size-3.5" />
                  {room.beds} bed{room.beds === 1 ? '' : 's'}
                </span>
                <span className="flex items-center gap-1">
                  <Users aria-hidden="true" className="size-3.5" />
                  Sleeps {room.maxOccupancy}
                </span>
              </p>
            </div>
            <div className="sm:text-right">
              <p className="font-semibold">
                {formatMoney(room.priceMinor, currency)}
                <span className="text-sm font-normal text-muted-foreground">
                  /night
                </span>
              </p>
              {room.stayTotalMinor !== null ? (
                <p className="text-sm">
                  {formatMoney(room.stayTotalMinor, currency)} for the stay
                </p>
              ) : null}
            </div>
            <RoomToggle
              room={{
                id: room.id,
                number: room.number,
                type: room.type,
                maxOccupancy: room.maxOccupancy,
                stayTotalMinor: room.stayTotalMinor ?? room.priceMinor * nights,
              }}
            />
          </li>
        ))}
      </ul>
      <Pagination
        page={rooms.page}
        totalPages={rooms.totalPages}
        hrefFor={hrefFor}
      />
    </div>
  );
}
