/**
 * Weekly wellbeing summary (FITGYMNESS_MASTER §5.11): what the user did in one Monday–Sunday
 * week, from data already logged. Pure and deterministic. It only reports what happened:
 * no scores, no comparisons with other weeks, nothing counted as "missed".
 */
import { isDueOn, type Habit } from '@/features/habits/domain/habits';
import { addDays, localDateKey } from '@/features/nutrition/domain/dates';
import { summarize, type SleepLog, type SleepSummary } from '@/features/sleep/domain/sleep';
import type { StatsSession, StatsSet } from '@/features/workouts/domain/stats';
import { secondsBetween } from '@/lib/time';

const COUNTED_SET_TYPES = new Set(['working', 'drop', 'failure']);

export interface WeekSummaryInput {
  /** Monday of the week (YYYY-MM-DD, local). */
  weekStart: string;
  /** Today's local date: later days of the current week have not happened yet. */
  today: string;
  /** Completed workouts (any range: only those started on a local day of this week count) and their sets. */
  sessions: readonly StatsSession[];
  sets: readonly StatsSet[];
  /** Local dates with at least one diary entry. */
  diaryDays: readonly string[];
  /** Water total per local date (only days with a log). */
  water: Readonly<Record<string, number>>;
  waterGoalMl: number | null;
  habits: readonly Habit[];
  habitDone: ReadonlyMap<string, ReadonlySet<string>>;
  sleep: readonly SleepLog[];
}

export interface WeekSummary {
  weekStart: string;
  weekEnd: string;
  /** Days of this week up to today (7 for past weeks, 0 for future ones). */
  daysSoFar: number;
  workouts: { count: number; sets: number; minutes: number };
  nutrition: { daysLogged: number };
  water: { daysLogged: number; averageMl: number | null; daysAtGoal: number | null };
  /** planned = due days up to today; done = checks on due days; extra = checks on other days (or while paused). */
  habits: { active: number; done: number; planned: number; extra: number };
  sleep: SleepSummary;
  /** True when nothing at all was logged this week. */
  empty: boolean;
}

export function weekSummary(input: WeekSummaryInput): WeekSummary {
  const weekEnd = addDays(input.weekStart, 6);
  const inWeek = (d: string) => d >= input.weekStart && d <= weekEnd;
  let daysSoFar = 0;
  for (let i = 0; i < 7; i++) if (addDays(input.weekStart, i) <= input.today) daysSoFar += 1;

  const sessions = input.sessions.filter((s) => inWeek(localDateKey(new Date(s.startedAt))));
  const sessionIds = new Set(sessions.map((s) => s.id));
  const minutes = Math.round(
    sessions.reduce((sum, s) => sum + (s.endedAt ? Math.max(0, secondsBetween(s.startedAt, s.endedAt)) : 0), 0) / 60,
  );
  const sets = input.sets.filter((s) => s.completed && sessionIds.has(s.sessionId) && COUNTED_SET_TYPES.has(s.setType)).length;

  const diaryDays = new Set(input.diaryDays.filter(inWeek));

  const waterDays = Object.entries(input.water).filter(([d, ml]) => inWeek(d) && ml > 0);
  const waterTotal = waterDays.reduce((s, [, ml]) => s + ml, 0);
  const goal = input.waterGoalMl;

  let done = 0;
  let planned = 0;
  let extra = 0;
  let active = 0;
  for (const h of input.habits) {
    if (!h.paused) active += 1;
    // Only days that have already come: the rest of the week is not "pending" yet.
    for (let i = 0; i < daysSoFar; i++) if (isDueOn(h, addDays(input.weekStart, i))) planned += 1;
    for (const d of input.habitDone.get(h.id) ?? []) {
      if (!inWeek(d)) continue;
      if (isDueOn(h, d)) done += 1;
      else extra += 1;
    }
  }

  const sleep = summarize(input.sleep.filter((l) => inWeek(l.date)));

  const summary: WeekSummary = {
    weekStart: input.weekStart,
    weekEnd,
    daysSoFar,
    workouts: { count: sessions.length, sets, minutes },
    nutrition: { daysLogged: diaryDays.size },
    water: {
      daysLogged: waterDays.length,
      averageMl: waterDays.length ? Math.round(waterTotal / waterDays.length) : null,
      daysAtGoal: goal == null ? null : waterDays.filter(([, ml]) => ml >= goal).length,
    },
    habits: { active, done, planned, extra },
    sleep,
    empty: false,
  };
  summary.empty =
    summary.workouts.count === 0 && summary.nutrition.daysLogged === 0 && summary.water.daysLogged === 0 && done + extra === 0 && sleep.nights === 0;
  return summary;
}
