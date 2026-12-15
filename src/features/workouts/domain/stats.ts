import { localDateKey } from '@/features/nutrition/domain/dates';
import type { MuscleGroup } from '@/features/exercises/domain/types';
import { secondsBetween, startOfWeek } from '@/lib/time';

import type { SetType } from './types';

/**
 * Basic training statistics (free tier, FITGYMNESS_MASTER §5.8): volume,
 * frequency, consistency and muscle distribution over a period. Pure and
 * deterministic: `now` is passed in; weeks are Monday-based in local time.
 * Only completed workouts and completed working/drop/failure sets count.
 * No streaks: consistency is "weeks with training", never a broken chain.
 */

export type StatsPeriod = '4w' | '12w' | 'all';

export interface StatsSession {
  id: string;
  startedAt: string;
  endedAt: string | null;
}

export interface StatsSet {
  sessionId: string;
  exerciseId: string;
  setType: SetType;
  weightKg: number | null;
  reps: number | null;
  completed: boolean;
}

export interface WeekBucket {
  /** Local date key (YYYY-MM-DD) of the week's Monday. */
  weekStart: string;
  workouts: number;
  sets: number;
  volumeKg: number;
}

export interface MuscleShare {
  muscle: MuscleGroup;
  sets: number;
}

export interface TrainingStats {
  workouts: number;
  sets: number;
  volumeKg: number;
  totalSeconds: number;
  /** Average duration of workouts with an end time; null when none has one. */
  averageSeconds: number | null;
  /** Weeks in the period with at least one workout, out of all weeks in it. */
  activeWeeks: number;
  totalWeeks: number;
  /** One bucket per week of the period, oldest first, empty weeks included (at most MAX_WEEKS). */
  weeks: WeekBucket[];
  /** Counted sets per primary muscle, most first. A set counts once for each primary muscle. */
  muscles: MuscleShare[];
  /** Counted sets whose exercise is unknown on this device (not in any muscle row). */
  unknownMuscleSets: number;
}

export const MAX_WEEKS = 26;
const WEEKS_IN: Record<Exclude<StatsPeriod, 'all'>, number> = { '4w': 4, '12w': 12 };
const COUNTED: ReadonlySet<SetType> = new Set(['working', 'drop', 'failure']);

/** Start (local Monday 00:00) of the period, or null for all time. */
export function periodStart(period: StatsPeriod, now: Date): Date | null {
  if (period === 'all') return null;
  const start = startOfWeek(now);
  start.setDate(start.getDate() - 7 * (WEEKS_IN[period] - 1));
  return start;
}

function weekKey(date: Date): string {
  return localDateKey(startOfWeek(date));
}

/** Week keys from the week of `from` to the week of `to`, oldest first. */
function weekKeys(from: Date, to: Date): string[] {
  const keys: string[] = [];
  const cursor = startOfWeek(from);
  const end = startOfWeek(to).getTime();
  while (cursor.getTime() <= end) {
    keys.push(localDateKey(cursor));
    cursor.setDate(cursor.getDate() + 7);
  }
  return keys;
}

export function computeStats(input: {
  sessions: readonly StatsSession[];
  sets: readonly StatsSet[];
  primaryMusclesOf: (exerciseId: string) => readonly MuscleGroup[] | null;
  period: StatsPeriod;
  now: Date;
}): TrainingStats {
  const { period, now, primaryMusclesOf } = input;
  const start = periodStart(period, now);
  const sessions = input.sessions
    .filter((s) => {
      const t = Date.parse(s.startedAt);
      return Number.isFinite(t) && t <= now.getTime() && (start == null || t >= start.getTime());
    })
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const inPeriod = new Map(sessions.map((s) => [s.id, s]));

  const first = sessions[0];
  const allKeys = start ? weekKeys(start, now) : first ? weekKeys(new Date(first.startedAt), now) : [];
  const buckets = new Map<string, WeekBucket>(allKeys.map((k) => [k, { weekStart: k, workouts: 0, sets: 0, volumeKg: 0 }]));
  const weekOfSession = new Map<string, string>();

  let totalSeconds = 0;
  let timed = 0;
  for (const s of sessions) {
    const key = weekKey(new Date(s.startedAt));
    weekOfSession.set(s.id, key);
    const bucket = buckets.get(key);
    if (bucket) bucket.workouts += 1;
    if (s.endedAt) {
      totalSeconds += secondsBetween(s.startedAt, s.endedAt);
      timed += 1;
    }
  }

  let setCount = 0;
  let volumeKg = 0;
  let unknownMuscleSets = 0;
  const muscleSets = new Map<MuscleGroup, number>();
  for (const set of input.sets) {
    if (!set.completed || !COUNTED.has(set.setType) || !inPeriod.has(set.sessionId)) continue;
    setCount += 1;
    const volume = set.weightKg != null && set.reps != null ? set.weightKg * set.reps : 0;
    volumeKg += volume;
    const bucket = buckets.get(weekOfSession.get(set.sessionId) ?? '');
    if (bucket) {
      bucket.sets += 1;
      bucket.volumeKg += volume;
    }
    const muscles = primaryMusclesOf(set.exerciseId);
    if (!muscles || muscles.length === 0) unknownMuscleSets += 1;
    else for (const m of new Set(muscles)) muscleSets.set(m, (muscleSets.get(m) ?? 0) + 1);
  }

  const weeks = [...buckets.values()];
  return {
    workouts: sessions.length,
    sets: setCount,
    volumeKg: round1(volumeKg),
    totalSeconds,
    averageSeconds: timed > 0 ? Math.round(totalSeconds / timed) : null,
    activeWeeks: weeks.filter((w) => w.workouts > 0).length,
    totalWeeks: weeks.length,
    weeks: weeks.slice(-MAX_WEEKS).map((w) => ({ ...w, volumeKg: round1(w.volumeKg) })),
    muscles: [...muscleSets.entries()]
      .map(([muscle, sets]) => ({ muscle, sets }))
      .sort((a, b) => b.sets - a.sets || a.muscle.localeCompare(b.muscle)),
    unknownMuscleSets,
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
