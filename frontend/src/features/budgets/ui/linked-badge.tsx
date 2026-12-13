import { Link2 } from 'lucide-react';

/**
 * ITN-27: marks a budget row that came from a linked booking. Its amount and currency are the
 * booking's and cannot be edited; deleting the row unlinks it (the booking itself stays).
 */
export function LinkedBadge() {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium text-muted-foreground"
      title="Linked booking: the amount and currency come from the booking"
    >
      <Link2 className="size-3" aria-hidden="true" />
      Booked
    </span>
  );
}

/** Shown in place of the amount and currency inputs when editing a linked row. */
export function LinkedAmount({ amount }: { amount: string }) {
  return (
    <div className="grid gap-1.5 sm:col-span-2">
      <span className="text-sm font-medium">Amount</span>
      <p className="text-sm">
        <span className="tabular-nums">{amount}</span>{' '}
        <span className="text-muted-foreground">
          from the linked booking. Delete this row to unlink it.
        </span>
      </p>
    </div>
  );
}
