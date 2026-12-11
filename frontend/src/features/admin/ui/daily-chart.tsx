import { formatCalendarDate, formatMoney } from '@/shared/lib/format';
import { chartGeometry } from '../model/analytics-chart';
import type { DailyAnalytics } from '../model/types';

const WIDTH = 720;
const HEIGHT = 200;

/**
 * Daily net revenue as plain SVG bars (BON-01). The figure has a text alternative, every bar has a
 * tooltip, and a table for screen readers holds the same numbers.
 */
export function DailyChart({
  daily,
  currency,
}: {
  daily: readonly DailyAnalytics[];
  currency: string;
}) {
  const { bars } = chartGeometry(daily, WIDTH, HEIGHT);
  const total = daily.reduce((sum, d) => sum + d.netRevenueMinor, 0);
  const first = daily[0]?.date;
  const last = daily[daily.length - 1]?.date;
  return (
    <figure className="grid gap-2">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`Daily net revenue, ${daily.length} days, ${formatMoney(total, currency)} in total`}
        className="h-48 w-full text-primary"
        preserveAspectRatio="none"
      >
        {bars.map((bar) => (
          <rect
            key={bar.date}
            x={bar.x}
            y={bar.y}
            width={bar.width}
            height={bar.height}
            fill="currentColor"
            data-testid="daily-bar"
          >
            <title>{`${formatCalendarDate(bar.date)}: ${formatMoney(bar.value, currency)}`}</title>
          </rect>
        ))}
      </svg>
      {first && last ? (
        <figcaption className="flex justify-between text-xs text-muted-foreground">
          <span>{formatCalendarDate(first)}</span>
          <span>{formatCalendarDate(last)}</span>
        </figcaption>
      ) : null}
      <table className="sr-only">
        <caption>Daily bookings and net revenue</caption>
        <thead>
          <tr>
            <th>Day</th>
            <th>Bookings</th>
            <th>Net revenue</th>
          </tr>
        </thead>
        <tbody>
          {daily.map((d) => (
            <tr key={d.date}>
              <td>{formatCalendarDate(d.date)}</td>
              <td>{d.bookings}</td>
              <td>{formatMoney(d.netRevenueMinor, currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
