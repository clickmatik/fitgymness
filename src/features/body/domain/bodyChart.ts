/**
 * Line chart geometry for the body log. Pure TS: the screen converts values into the display unit
 * first, then asks for positions as fractions (0–1) of the plot area.
 * The x position follows the calendar (gaps between entries stay visible); the y range is padded
 * and does not start at zero, so small changes are readable without exaggerating them.
 */
import { latestPerDate, type BodyField, type BodyLog } from './body';

export interface SeriesPoint {
  date: string;
  value: number;
}

/** Values of one field, oldest → newest, one per date. Days without that value are left out. */
export function bodySeries(logs: readonly BodyLog[], field: BodyField): SeriesPoint[] {
  return [...latestPerDate(logs)]
    .reverse()
    .filter((l) => l[field] != null)
    .map((l) => ({ date: l.date, value: l[field] as number }));
}

/** Whole days from `a` to `b` (YYYY-MM-DD), DST-safe. */
export function daysBetween(a: string, b: string): number {
  const ms = (k: string) => Date.UTC(Number(k.slice(0, 4)), Number(k.slice(5, 7)) - 1, Number(k.slice(8, 10)));
  return Math.round((ms(b) - ms(a)) / 86_400_000);
}

export interface ChartScale {
  /** Bottom and top of the y axis, in display units. */
  lo: number;
  hi: number;
}

/**
 * A padded y range around the values: at least `minSpan` units tall (so a 0,2 kg wobble is not
 * drawn as a cliff) and rounded outwards to whole units.
 */
export function chartScale(values: readonly number[], minSpan = 2): ChartScale {
  if (values.length === 0) return { lo: 0, hi: minSpan };
  const min = Math.min(...values);
  const max = Math.max(...values);
  const mid = (min + max) / 2;
  const half = Math.max((max - min) * 0.6, minSpan / 2);
  const lo = Math.floor(mid - half);
  const hi = Math.ceil(mid + half);
  return { lo: Math.max(0, lo), hi: Math.max(hi, Math.max(0, lo) + 1) };
}

export interface PlotPoint extends SeriesPoint {
  /** 0 = start of the range, 1 = end. */
  x: number;
  /** 0 = bottom (scale.lo), 1 = top (scale.hi). */
  y: number;
}

/**
 * Positions for each point between the dates `from` and `to` (inclusive). Points outside the
 * range are clamped. A one-day range puts the point in the middle.
 */
export function plotPoints(series: readonly SeriesPoint[], from: string, to: string, scale: ChartScale): PlotPoint[] {
  const span = daysBetween(from, to);
  const ySpan = scale.hi - scale.lo;
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  return series.map((p) => ({
    ...p,
    x: span <= 0 ? 0.5 : clamp(daysBetween(from, p.date) / span),
    y: ySpan <= 0 ? 0.5 : clamp((p.value - scale.lo) / ySpan),
  }));
}

/** Smallest and largest value of a series (for the screen reader summary). */
export function seriesExtent(series: readonly SeriesPoint[]): { min: SeriesPoint; max: SeriesPoint } | null {
  if (series.length === 0) return null;
  let min = series[0] as SeriesPoint;
  let max = min;
  for (const p of series) {
    if (p.value < min.value) min = p;
    if (p.value > max.value) max = p;
  }
  return { min, max };
}
