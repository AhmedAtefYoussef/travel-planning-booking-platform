import { BedDouble, Plus } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import type { Page } from '@/shared/api/types';
import { formatMoney } from '@/shared/lib/format';
import { buttonVariants } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { Pagination } from '@/shared/ui/pagination';
import type { ManagedRoom } from '../api/dashboard.server';

type RoomsTableProps = {
  base: string;
  rooms: Page<ManagedRoom>;
  currency: string;
};

/** HTL-03 to HTL-06: the hotel's rooms, inactive ones included, 10 per page (GEN-05). Server-safe. */
export function RoomsTable({ base, rooms, currency }: RoomsTableProps) {
  const add = (
    <Link href={`${base}/new` as Route} className={buttonVariants()}>
      <Plus aria-hidden="true" />
      Add room
    </Link>
  );
  if (rooms.total === 0)
    return (
      <EmptyState
        icon={BedDouble}
        title="No rooms yet"
        description="Add your first room, then give it the dates it can be booked."
        action={add}
      />
    );
  return (
    <div className="grid gap-4">
      <div>{add}</div>
      <ul className="grid gap-3">
        {rooms.items.map((room) => (
          <li
            key={room.id}
            className="grid gap-3 rounded-xl border bg-card p-4 text-card-foreground sm:grid-cols-[1fr_auto] sm:items-center"
          >
            <div className="grid gap-1">
              <p className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">Room {room.number}</span>
                <span className="text-muted-foreground">{room.type}</span>
                <span
                  className={
                    room.isActive
                      ? 'rounded-full bg-success/12 px-2 py-0.5 text-xs font-medium text-success'
                      : 'rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground'
                  }
                >
                  {room.isActive ? 'Active' : 'Inactive'}
                </span>
              </p>
              <p className="text-sm text-muted-foreground">
                {room.details
                  ? `${room.details.beds} bed${room.details.beds === 1 ? '' : 's'} · sleeps ${room.details.maxOccupancy} · ${formatMoney(room.details.priceMinor, currency)}/night`
                  : 'Hidden from travellers while inactive.'}
              </p>
            </div>
            <Link
              href={`${base}/${room.id}` as Route}
              aria-label={`Manage room ${room.number}`}
              className={buttonVariants({ variant: 'outline' })}
            >
              Manage
            </Link>
          </li>
        ))}
      </ul>
      <Pagination
        page={rooms.page}
        totalPages={rooms.totalPages}
        hrefFor={(p) => (p > 1 ? `${base}?page=${p}` : base)}
      />
    </div>
  );
}
