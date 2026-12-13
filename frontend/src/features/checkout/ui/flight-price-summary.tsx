import { formatMoney } from '@/shared/lib/format';
import { Separator } from '@/shared/ui/separator';
import { Spinner } from '@/shared/ui/spinner';
import type { FlightQuote } from '../api/checkout-api';
import { PassengerList } from './passenger-list';

/**
 * The price box beside the passenger forms (FLT-21): an estimate until the details are complete, then
 * the API's quote line by line. The totals always come from the quote, never from the browser.
 */
export function FlightPriceSummary({
  quote,
  error,
  loading,
  ready,
  estimate,
}: {
  quote?: FlightQuote;
  error?: string;
  loading: boolean;
  ready: boolean;
  estimate: string;
}) {
  if (!quote) {
    return (
      <div className="grid gap-2 text-sm">
        {ready ? null : (
          <>
            <div className="flex justify-between">
              <span>Estimated fare, before infants and bags</span>
              <span className="font-medium">{estimate}</span>
            </div>
            <p className="text-muted-foreground">
              Complete the passenger details to see the final price.
            </p>
          </>
        )}
        {loading ? <Spinner label="Calculating the price" /> : null}
        {error ? (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        ) : null}
      </div>
    );
  }
  return <QuoteLines quote={quote} loading={loading} />;
}

function QuoteLines({
  quote,
  loading,
}: {
  quote: FlightQuote;
  loading: boolean;
}) {
  const money = (n: number) => formatMoney(n, quote.currency);
  const infants = quote.passengers.filter((p) => p.type === 'INFANT').length;
  // Infants travel on a lap: one infant fare per segment, not a seat.
  const infantTotal = quote.segments.reduce(
    (sum, s) => sum + s.infantFareMinor * infants,
    0,
  );
  return (
    <div className="grid gap-2 text-sm">
      <PassengerList passengers={quote.passengers} />
      <Separator />
      {quote.segments.map((s) => (
        <div key={s.flightId} className="flex justify-between gap-2">
          <span>
            {s.flightNumber} × {s.seats} seat{s.seats === 1 ? '' : 's'}
          </span>
          <span>{money(s.fareMinor * s.seats)}</span>
        </div>
      ))}
      {infantTotal > 0 ? (
        <div className="flex justify-between gap-2">
          <span>Infant fares</span>
          <span>{money(infantTotal)}</span>
        </div>
      ) : null}
      <div className="flex justify-between gap-2">
        <span>
          Extra bags ({quote.passengers.reduce((n, p) => n + p.extraBags, 0)})
        </span>
        <span>{money(quote.extraBagsMinor)}</span>
      </div>
      <Separator />
      <div
        aria-live="polite"
        className="flex justify-between gap-2 text-base font-semibold"
      >
        <span>Total</span>
        <span>
          {loading ? (
            <Spinner label="Updating the price" />
          ) : (
            money(quote.totalMinor)
          )}
        </span>
      </div>
    </div>
  );
}
