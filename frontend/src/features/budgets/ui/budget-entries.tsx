'use client';

import { Pencil, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { describeApiError } from '@/shared/api/describe-error';
import { formatMoney } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import type { Currency } from '../api/budgets.server';
import { deleteEntry } from '../api/entries-api';
import { CATEGORY_LABELS } from '../model/categories';
import type { BudgetEntry, DayOption } from '../model/entries';
import { EntryForm } from './entry-form';
import { LinkedBadge } from './linked-badge';

type BudgetEntriesProps = {
  itineraryId: string;
  /** This page of entries (10, oldest first). */
  entries: readonly BudgetEntry[];
  days: readonly DayOption[];
  currencies: readonly Currency[];
  /** The currency a new entry starts in: the one the totals are shown in. */
  defaultCurrency: string;
};

/**
 * ITN-14: add, edit and delete the itinerary's budget entries. Each save re-renders the page, so
 * the totals above and this list come fresh from the API. Delete asks first (GEN-03).
 */
export function BudgetEntries({
  itineraryId,
  entries,
  days,
  currencies,
  defaultCurrency,
}: BudgetEntriesProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const router = useRouter();
  const dayLabel = new Map(days.map((day) => [day.id, day.label]));
  const formProps = {
    itineraryId,
    days,
    currencies,
    defaults: { dayId: days[0]?.id ?? '', currency: defaultCurrency },
  };

  async function remove(entry: BudgetEntry) {
    try {
      await deleteEntry(entry.id, itineraryId);
    } catch (error) {
      // ConfirmDialog shows this message and stays open.
      throw new Error(describeApiError(error).message);
    }
    toast.success('Entry deleted.');
    router.refresh();
  }

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Add an entry</CardTitle>
        </CardHeader>
        <CardContent>
          {days.length > 0 ? (
            <EntryForm {...formProps} />
          ) : (
            <p className="text-sm text-muted-foreground">
              Add a day to the itinerary before adding costs.
            </p>
          )}
        </CardContent>
      </Card>

      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No entries on this page yet.
        </p>
      ) : (
        <ul className="grid gap-3" aria-label="Budget entries">
          {entries.map((entry) => {
            const day = dayLabel.get(entry.dayId) ?? 'Unknown day';
            const category = CATEGORY_LABELS[entry.category];
            const name = `${category} on ${day}`;
            return (
              <li key={entry.id} className="rounded-xl border bg-card p-4">
                {editing === entry.id ? (
                  <EntryForm
                    {...formProps}
                    entry={entry}
                    onDone={() => setEditing(null)}
                    onCancel={() => setEditing(null)}
                  />
                ) : (
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="grid gap-0.5">
                      <p className="flex flex-wrap items-center gap-1.5 font-medium">
                        <span>
                          {category} ·{' '}
                          <span className="tabular-nums">
                            {formatMoney(entry.amountMinor, entry.currency)}
                          </span>
                        </span>
                        {entry.bookingId ? <LinkedBadge /> : null}
                      </p>
                      <p className="text-sm text-muted-foreground">{day}</p>
                      {entry.note ? (
                        <p className="text-sm">{entry.note}</p>
                      ) : null}
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={`Edit ${name}`}
                        onClick={() => setEditing(entry.id)}
                      >
                        <Pencil aria-hidden="true" />
                        Edit
                      </Button>
                      <ConfirmDialog
                        trigger={
                          <Button
                            variant="outline"
                            size="sm"
                            aria-label={`Delete ${name}`}
                          >
                            <Trash2 aria-hidden="true" />
                            Delete
                          </Button>
                        }
                        title="Delete this entry?"
                        description={`${category}, ${formatMoney(entry.amountMinor, entry.currency)} on ${day}. The totals are updated straight away.${entry.bookingId ? ' This unlinks the booking; the booking itself is not cancelled.' : ''}`}
                        confirmLabel="Delete entry"
                        destructive
                        onConfirm={() => remove(entry)}
                      />
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
