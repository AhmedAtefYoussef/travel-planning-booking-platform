/** Geometry of the daily bar chart (BON-01). Pure: the SVG only draws what this returns. */
import type { DailyAnalytics } from './types';

export type ChartBar = {
  date: string;
  /** Net revenue in minor units (negative only if refunds exceed the payments of that day). */
  value: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type ChartGeometry = {
  bars: ChartBar[];
  /** The y of the zero line. */
  baseline: number;
  max: number;
};

/** Bars for the daily net revenue inside a width x height box; negative days hang below the baseline. */
export function chartGeometry(
  daily: readonly DailyAnalytics[],
  width: number,
  height: number,
): ChartGeometry {
  const values = daily.map((d) => d.netRevenueMinor);
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const span = max - min || 1;
  const baseline = (max / span) * height;
  const slot = daily.length > 0 ? width / daily.length : width;
  const barWidth = Math.max(1, slot * 0.7);
  const bars = daily.map((d): ChartBar => {
    const i = daily.indexOf(d);
    const h = (Math.abs(d.netRevenueMinor) / span) * height;
    return {
      date: d.date,
      value: d.netRevenueMinor,
      x: i * slot + (slot - barWidth) / 2,
      y: d.netRevenueMinor >= 0 ? baseline - h : baseline,
      width: barWidth,
      height: h,
    };
  });
  return { bars, baseline, max };
}
