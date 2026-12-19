/**
 * Day streak (founder decisions 2026-12-19). Pure and deterministic.
 *
 * Counts DAYS in a row, and rest days are part of the streak: resting the days your weekly goal
 * leaves free never breaks it. With a goal of N training days a week you may rest up to
 * `allowedRest(N)` days in a row (e.g. goal 3 → 2 days, goal 5 → 1 day). Longer breaks use saved
 * rest days (earned by training), and only when those run out does a new streak start.
 * Today never breaks it: you still have the whole day.
 */
import { DAY_STREAK } from '@/config/powerLevel';
import { addDays, dateFromKey } from '@/features/nutrition/domain/dates';

export interface DayStreak {
  /** Training days per week the rest allowance comes from. */
  goal: number;
  /** Rest days in a row that are always fine. */
  allowedRest: number;
  /** Days in the current streak, rest days included (0 = no streak). */
  days: number;
  /** Training days inside the current streak. */
  trainedDays: number;
  /** Longest streak ever, in days. */
  bestDays: number;
  trainedToday: boolean;
  /** Extra rest days saved for longer breaks. */
  savedRest: number;
  /** Days you can still rest in a row from today without losing the streak (0 when there is none). */
  restLeft: number;
}

export function streakGoal(weeklyDays: number | null | undefined): number {
  if (weeklyDays == null || !Number.isFinite(weeklyDays)) return DAY_STREAK.defaultGoal;
  return Math.min(7, Math.max(1, Math.round(weeklyDays)));
}

/** Rest days in a row the goal allows: the free days of the week spread between training days. */
export function allowedRest(goal: number): number {
  return Math.ceil((7 - goal) / goal);
}

const between = (a: string, b: string) => Math.round((dateFromKey(b).getTime() - dateFromKey(a).getTime()) / 86_400_000);

/**
 * @param trainingDays local dates (YYYY-MM-DD) with at least one counted workout, any order
 * @param today today's local date
 */
export function dayStreak(trainingDays: readonly string[], weeklyDays: number | null | undefined, today: string): DayStreak {
  const goal = streakGoal(weeklyDays);
  const free = allowedRest(goal);
  const days = [...new Set(trainingDays)].filter((d) => d <= today).sort();
  const empty: DayStreak = { goal, allowedRest: free, days: 0, trainedDays: 0, bestDays: 0, trainedToday: false, savedRest: DAY_STREAK.startingSavedRest, restLeft: 0 };
  if (days.length === 0) return empty;

  let start = days[0] as string;
  let trained = 0;
  let saved: number = DAY_STREAK.startingSavedRest;
  let best = 0;
  const earn = () => {
    trained += 1;
    if (trained % DAY_STREAK.earnRestEvery === 0) saved = Math.min(DAY_STREAK.maxSavedRest, saved + 1);
  };
  earn();
  for (let i = 1; i < days.length; i++) {
    const prev = days[i - 1] as string;
    const day = days[i] as string;
    const extra = between(prev, day) - 1 - free;
    if (extra > 0 && extra <= saved) saved -= extra;
    else if (extra > 0) {
      best = Math.max(best, between(start, prev) + 1);
      start = day;
      trained = 0;
      saved = DAY_STREAK.startingSavedRest;
    }
    earn();
  }

  const last = days[days.length - 1] as string;
  const trainedToday = last === today;
  // Rest days already taken since the last workout, not counting today (today is still open).
  const restSoFar = trainedToday ? 0 : between(last, today) - 1;
  const usable = free + saved;
  if (restSoFar > usable) {
    best = Math.max(best, between(start, last) + 1);
    return { ...empty, bestDays: best };
  }
  // Rest beyond the free allowance is already spent from the saved days.
  const savedLeft = saved - Math.max(0, restSoFar - free);
  const through = trainedToday ? today : addDays(today, -1);
  const length = between(start, through) + 1;
  best = Math.max(best, length);
  return {
    goal,
    allowedRest: free,
    days: length,
    trainedDays: trained,
    bestDays: best,
    trainedToday,
    savedRest: savedLeft,
    restLeft: usable - restSoFar,
  };
}

