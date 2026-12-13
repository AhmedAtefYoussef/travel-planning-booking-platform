'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { ROUTES } from '@/shared/config/routes';
import { DiscardChangesLink } from '@/shared/forms/discard-changes-link';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { Spinner } from '@/shared/ui/spinner';
import type { FlightLeg } from '../api/flight-legs.server';
import { flightBackHref } from '../model/back-links';
import type { FlightSelection } from '../model/passengers';
import { FlightLegsCard } from './flight-legs-card';
import { FlightPriceSummary } from './flight-price-summary';
import { PassengerCard } from './passenger-card';
import { useFlightDetailsForm } from './use-flight-details-form';

/**
 * Passenger details for a flight booking (FLT-19), with the live price (FLT-21) and the seat hold
 * (FLT-22). Flight times are shown in each airport's own zone (GEN-06). The state lives in
 * `useFlightDetailsForm`; this component only lays the pieces out.
 */
export function FlightDetailsForm({
  selection,
  legs,
}: {
  selection: FlightSelection;
  legs: FlightLeg[];
}) {
  const f = useFlightDetailsForm(selection, legs);

  return (
    <form
      noValidate
      onSubmit={f.onSubmit}
      className="grid gap-6 lg:grid-cols-[1fr_22rem]"
    >
      <div className="grid content-start gap-6">
        <FlightLegsCard selection={selection} legs={legs} />
        {f.slots.map((expected, i) => (
          <PassengerCard
            key={i}
            index={i}
            expected={expected}
            form={f.form}
            onDate={f.firstDate}
            maxBags={f.maxBags}
            maxKgPerBag={f.maxKgPerBag}
            bagPrice={f.bagPrice}
          />
        ))}
      </div>

      <Card className="h-fit lg:sticky lg:top-6">
        <CardHeader>
          <CardTitle>Price summary</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <FlightPriceSummary
            quote={f.quote.shownQuote}
            error={f.quote.error}
            loading={f.quote.loading}
            ready={f.quote.ready}
            estimate={f.estimate}
          />
          {f.listError ? (
            <p role="alert" className="text-sm text-destructive">
              {f.listError}
            </p>
          ) : null}
          {f.rootError ? (
            <div role="alert" className="grid gap-2 text-sm text-destructive">
              <p>{f.rootError}</p>
              {f.soldOut ? (
                <Link href={ROUTES.flights as Route} className="underline">
                  Back to flight search
                </Link>
              ) : null}
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={f.isSubmitting}>
              {f.isSubmitting ? <Spinner label="Holding seats" /> : null}
              Hold seats and continue
            </Button>
            <DiscardChangesLink
              href={flightBackHref(selection)}
              dirty={f.dirty}
            >
              Cancel
            </DiscardChangesLink>
          </div>
          <p className="text-sm text-muted-foreground">
            Your seats are held for 10 minutes while you review the policies and
            pay.
          </p>
        </CardContent>
      </Card>
    </form>
  );
}
