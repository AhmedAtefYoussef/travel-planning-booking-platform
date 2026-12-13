'use client';

import { ArrowRight, Pencil, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { describeApiError } from '@/shared/api/describe-error';
import { formatMoney } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import type { Currency } from '../api/budgets.server';
import { deleteTransport } from '../api/transport-api';
import type { DayOption } from '../model/entries';
import {
  MODE_LABELS,
  type CityGroup,
  type TransportCost,
} from '../model/transport';
import { LinkedBadge } from './linked-badge';
import { TransportForm } from './transport-form';

type TransportCostsProps = {
  itineraryId: string;
  /** This page of transport costs (10, oldest first). */
  costs: readonly TransportCost[];
  days: readonly DayOption[];
  cities: readonly CityGroup[];
  currencies: readonly Currency[];
  /** The currency a new trip starts in: the one the totals are shown in. */
  defaultCurrency: string;
};

/**
 * ITN-16: add, edit and delete the intercity transport costs between the itinerary's cities. They
 * count under "Intercity transport" in the totals above. Delete asks first (GEN-03).
 */
export function TransportCosts({
  itineraryId,
  costs,
  days,
  cities,
  currencies,
  defaultCurrency,
}: TransportCostsProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const router = useRouter();
  const dayLabel = new Map(days.map((day) => [day.id, day.label]));
  const cityName = new Map(
    cities.flatMap((group) => group.cities.map((c) => [c.cityId, c.name])),
  );
  const nameOf = (cityId: string) => cityName.get(cityId) ?? cityId;
  const formProps = {
    itineraryId,
    days,
    cities,
    currencies,
    defaults: { dayId: days[0]?.id ?? '', currency: defaultCurrency },
  };

  async function remove(cost: TransportCost) {
    try {
      await deleteTransport(cost.id, itineraryId);
    } catch (error) {
      // ConfirmDialog shows this message and stays open.
      throw new Error(describeApiError(error).message);
    }
    toast.success('Transport cost deleted.');
    router.refresh();
  }

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Add transport</CardTitle>
        </CardHeader>
        <CardContent>
          {days.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Add a day to the itinerary before adding costs.
            </p>
          ) : cities.length === 0 ? (
            <p role="alert" className="text-sm text-destructive">
              The city list could not be loaded. Reload the page to try again.
            </p>
          ) : (
            <TransportForm {...formProps} />
          )}
        </CardContent>
      </Card>

      {costs.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No transport costs on this page yet.
        </p>
      ) : (
        <ul className="grid gap-3" aria-label="Transport costs">
          {costs.map((cost) => {
            const day = dayLabel.get(cost.dayId) ?? 'Unknown day';
            const route = `${nameOf(cost.fromCityId)} to ${nameOf(cost.toCityId)}`;
            const mode = MODE_LABELS[cost.mode];
            const amount = formatMoney(cost.amountMinor, cost.currency);
            const name = `${mode} from ${route}`;
            return (
              <li key={cost.id} className="rounded-xl border bg-card p-4">
                {editing === cost.id ? (
                  <TransportForm
                    {...formProps}
                    cost={cost}
                    onDone={() => setEditing(null)}
                    onCancel={() => setEditing(null)}
                  />
                ) : (
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="grid gap-0.5">
                      <p className="flex flex-wrap items-center gap-1.5 font-medium">
                        {mode} · {nameOf(cost.fromCityId)}
                        <ArrowRight
                          className="size-4"
                          aria-label="to"
                          role="img"
                        />
                        {nameOf(cost.toCityId)} ·{' '}
                        <span className="tabular-nums">{amount}</span>
                        {cost.bookingId ? <LinkedBadge /> : null}
                      </p>
                      <p className="text-sm text-muted-foreground">{day}</p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={`Edit ${name}`}
                        onClick={() => setEditing(cost.id)}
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
                        title="Delete this transport cost?"
                        description={`${mode} from ${route}, ${amount} on ${day}. The totals are updated straight away.${cost.bookingId ? ' This unlinks the booking; the booking itself is not cancelled.' : ''}`}
                        confirmLabel="Delete transport cost"
                        destructive
                        onConfirm={() => remove(cost)}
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
