/**
 * Weekly streak (founder decision 2026-12-19). Pure and deterministic.
 *
 * Rest-friendly by design: it counts WEEKS, not days, so rest days inside a week never break it.
 * A week counts when the user trained on `goal` different days (training more never counts
 * more, so there is no reason to skip rest). Weeks that count earn rest weeks, which cover a
 * week below the goal automatically (holidays, illness, a deload). The current week can only
 * add to the streak, never break it: it is judged once it has ended.
 */
import { WEEKLY_STREAK } from '@/config/powerLevel';
import { weekStartKey } from '@/features/habits/domain/habits';
import { addDays } from '@/features/nutrition/domain/dates';

export interface WeeklyStreak {
  /** Training days per week needed for a week to count. */
  goal: number;
  /** Weeks in a row that count (rest weeks keep it alive but do not add). */
  weeks: number;
  /** Training days inside those weeks (each week adds at most `goal`). */
  days: number;
  /** Longest run of weeks ever. */
  bestWeeks: number;
  /** Different days trained this week so far. */
  thisWeekDays: number;
  thisWeekMet: boolean;
  /** Rest weeks saved for later. */
  restWeeks: number;
  /** Rest weeks used inside the current streak. */
  restWeeksUsed: number;
}

/** Clamp a profile value to a valid goal (1–7), or the default when unset. */
export function streakGoal(weeklyDays: number | null | undefined): number {
  if (weeklyDays == null || !Number.isFinite(weeklyDays)) return WEEKLY_STREAK.defaultGoal;
  return Math.min(7, Math.max(1, Math.round(weeklyDays)));
}

/**
 * @param trainingDays local dates (YYYY-MM-DD) with at least one counted workout, any order
 * @param today today's local date
 */
export function weeklyStreak(trainingDays: readonly string[], weeklyDays: number | null | undefined, today: string): WeeklyStreak {
  const goal = streakGoal(weeklyDays);
  const perWeek = new Map<string, number>();
  for (const d of new Set(trainingDays)) {
    if (d > today) continue;
    const w = weekStartKey(d);
    perWeek.set(w, (perWeek.get(w) ?? 0) + 1);
  }
  const currentWeek = weekStartKey(today);
  const thisWeekDays = perWeek.get(currentWeek) ?? 0;
  const thisWeekMet = thisWeekDays >= goal;

  let weeks = 0;
  let days = 0;
  let best = 0;
  let rest: number = WEEKLY_STREAK.startingRestWeeks;
  let restUsed = 0;
  let sinceEarn = 0;
  const first = [...perWeek.keys()].sort()[0];
  if (first) {
    for (let w = first; w < currentWeek; w = addDays(w, 7)) {
      const n = perWeek.get(w) ?? 0;
      if (n >= goal) {
        weeks += 1;
        days += goal;
        sinceEarn += 1;
        if (sinceEarn >= WEEKLY_STREAK.earnRestEvery) {
          sinceEarn = 0;
          rest = Math.min(WEEKLY_STREAK.maxRestWeeks, rest + 1);
        }
      } else if (weeks > 0 && rest > 0) {
        // A rest week: the streak is kept, the days trained still add up.
        rest -= 1;
        restUsed += 1;
        days += Math.min(n, goal);
      } else {
        weeks = 0;
        days = 0;
        restUsed = 0;
        sinceEarn = 0;
        rest = WEEKLY_STREAK.startingRestWeeks;
      }
      best = Math.max(best, weeks);
    }
  }
  // This week only adds: its days count now, the week itself once it reaches the goal.
  days += Math.min(thisWeekDays, goal);
  if (thisWeekMet) weeks += 1;
  best = Math.max(best, weeks);
  return { goal, weeks, days, bestWeeks: best, thisWeekDays, thisWeekMet, restWeeks: rest, restWeeksUsed: restUsed };
}
