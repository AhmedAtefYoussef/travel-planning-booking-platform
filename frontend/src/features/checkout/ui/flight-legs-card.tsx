import { formatInZone } from '@/shared/lib/format';
import { Badge } from '@/shared/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import type { FlightLeg } from '../api/flight-legs.server';
import type { FlightSelection } from '../model/passengers';

/**
 * The flights being booked, above the passenger forms (FLT-19). Each time is shown in its airport's
 * own zone (GEN-06); the badge tells outbound from return on a round trip.
 */
export function FlightLegsCard({
  selection,
  legs,
}: {
  selection: FlightSelection;
  legs: FlightLeg[];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Your flights</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {legs.map((leg, i) => (
          <div key={leg.flightId} className="grid gap-1 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              {selection.return ? (
                <Badge variant="secondary">
                  {i === 0 ? 'Outbound' : 'Return'}
                </Badge>
              ) : null}
              <span className="font-medium">
                {leg.from.airport} → {leg.to.airport}
              </span>
              <span className="text-muted-foreground">
                {leg.flightNumber} · {leg.airlineName} · {leg.cabinClass}
              </span>
            </div>
            <p>
              Departs {formatInZone(leg.from.utc, leg.from.timeZone)}
              <br />
              Arrives {formatInZone(leg.to.utc, leg.to.timeZone)}
            </p>
            <p className="text-muted-foreground">
              {leg.freeBags} free bag{leg.freeBags === 1 ? '' : 's'} ×{' '}
              {leg.maxKgPerBag} kg included
            </p>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
