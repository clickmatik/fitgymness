import { estimateOneRepMax, isCountedSet } from './calculations';
import type { SetType } from './types';

export type TrackingType = 'weight_reps' | 'bodyweight_reps' | 'duration' | 'distance_duration';

/** One completed set with the start time of the session it belongs to. */
export interface ProgressSetInput {
  sessionId: string;
  sessionStartedAt: string;
  setType: SetType;
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
}

/** Per-session aggregate for one exercise. Null when the session has no data for that metric. */
export interface ExerciseProgressPoint {
  sessionId: string;
  date: string;
  setCount: number;
  topWeightKg: number | null;
  bestE1rmKg: number | null;
  volumeKg: number;
  bestReps: number | null;
  bestDurationSeconds: number | null;
}

export type ProgressMetric = 'e1rm' | 'topWeight' | 'volume' | 'reps' | 'duration';

/** Metrics that make sense for each tracking type; the first is the default. */
export function metricsFor(tracking: TrackingType): ProgressMetric[] {
  switch (tracking) {
    case 'weight_reps':
      return ['e1rm', 'topWeight', 'volume'];
    case 'bodyweight_reps':
      return ['reps'];
    case 'duration':
    case 'distance_duration':
      return ['duration'];
  }
}

function maxOrNull(values: number[]): number | null {
  return values.length === 0 ? null : Math.max(...values);
}

/**
 * Groups completed sets into one point per session, oldest first.
 * Warm-ups never count (same rule as volume and records).
 * Sessions whose sets are all warm-ups produce no point.
 */
export function buildProgressPoints(sets: readonly ProgressSetInput[]): ExerciseProgressPoint[] {
  const bySession = new Map<string, ProgressSetInput[]>();
  for (const s of sets) {
    if (!isCountedSet({ setType: s.setType, completed: true })) continue;
    const list = bySession.get(s.sessionId) ?? [];
    list.push(s);
    bySession.set(s.sessionId, list);
  }
  const points: ExerciseProgressPoint[] = [];
  for (const [sessionId, list] of bySession) {
    const weighted = list.filter((s) => (s.weightKg ?? 0) > 0 && (s.reps ?? 0) > 0);
    const e1rms = weighted
      .map((s) => estimateOneRepMax(s.weightKg as number, s.reps as number))
      .filter((v): v is number => v != null);
    points.push({
      sessionId,
      date: (list[0] as ProgressSetInput).sessionStartedAt,
      setCount: list.length,
      topWeightKg: maxOrNull(weighted.map((s) => s.weightKg as number)),
      bestE1rmKg: maxOrNull(e1rms),
      volumeKg: weighted.reduce((sum, s) => sum + (s.weightKg as number) * (s.reps as number), 0),
      bestReps: maxOrNull(list.filter((s) => (s.reps ?? 0) > 0).map((s) => s.reps as number)),
      bestDurationSeconds: maxOrNull(list.filter((s) => (s.durationSeconds ?? 0) > 0).map((s) => s.durationSeconds as number)),
    });
  }
  return points.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.sessionId < b.sessionId ? -1 : 1));
}

export function metricValue(point: ExerciseProgressPoint, metric: ProgressMetric): number | null {
  switch (metric) {
    case 'e1rm':
      return point.bestE1rmKg;
    case 'topWeight':
      return point.topWeightKg;
    case 'volume':
      return point.volumeKg > 0 ? point.volumeKg : null;
    case 'reps':
      return point.bestReps;
    case 'duration':
      return point.bestDurationSeconds;
  }
}

export interface MetricSeriesPoint {
  sessionId: string;
  date: string;
  value: number;
}

/** The last `limit` sessions that have a value for the metric, oldest first. */
export function metricSeries(points: readonly ExerciseProgressPoint[], metric: ProgressMetric, limit = 12): MetricSeriesPoint[] {
  const series: MetricSeriesPoint[] = [];
  for (const p of points) {
    const value = metricValue(p, metric);
    if (value != null) series.push({ sessionId: p.sessionId, date: p.date, value });
  }
  return limit > 0 ? series.slice(-limit) : series;
}

export interface ProgressSummary {
  first: number;
  latest: number;
  best: number;
  /** latest − first, in the metric's own unit. */
  change: number;
  /** Relative change in percent (rounded to 1 decimal), null when first is 0. */
  changePct: number | null;
  sessions: number;
}

/** Summary over the whole history for one metric. Null without any value. */
export function summarizeProgress(points: readonly ExerciseProgressPoint[], metric: ProgressMetric): ProgressSummary | null {
  const series = metricSeries(points, metric, 0);
  if (series.length === 0) return null;
  const first = (series[0] as MetricSeriesPoint).value;
  const latest = (series[series.length - 1] as MetricSeriesPoint).value;
  const change = round2(latest - first);
  return {
    first: round2(first),
    latest: round2(latest),
    best: round2(Math.max(...series.map((s) => s.value))),
    change,
    changePct: first > 0 ? Math.round(((latest - first) / first) * 1000) / 10 : null,
    sessions: series.length,
  };
}

/** Bar heights as a 0..1 fraction of the series max (min 0.04 so a bar is always visible). */
export function barFractions(values: readonly number[]): number[] {
  const max = Math.max(0, ...values);
  if (max <= 0) return values.map(() => 0);
  return values.map((v) => (v <= 0 ? 0 : Math.max(0.04, v / max)));
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
