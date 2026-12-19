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
  /** Today is inside a pause. */
  paused: boolean;
}

export function streakGoal(weeklyDays: number | null | undefined): number {
  if (weeklyDays == null || !Number.isFinite(weeklyDays)) return DAY_STREAK.defaultGoal;
  return Math.min(7, Math.max(1, Math.round(weeklyDays)));
}

/** Rest days in a row the goal allows: the free days of the week spread between training days. */
export function allowedRest(goal: number): number {
  return Math.ceil((7 - goal) / goal);
}

/** A pause (holidays, illness…): its days neither add to the streak nor count as rest. `end` null = still paused. */
export interface StreakPause {
  start: string;
  end: string | null;
}

/** Days in [from, to] (inclusive) that fall inside a pause. Open pauses run through `today`. */
export function pausedDays(pauses: readonly StreakPause[], from: string, to: string, today: string): number {
  if (to < from) return 0;
  const covered = new Set<string>();
  for (const p of pauses) {
    const a = p.start > from ? p.start : from;
    const pEnd = p.end ?? today;
    const b = pEnd < to ? pEnd : to;
    for (let d = a; d <= b; d = addDays(d, 1)) covered.add(d);
  }
  return covered.size;
}

const between = (a: string, b: string) => Math.round((dateFromKey(b).getTime() - dateFromKey(a).getTime()) / 86_400_000);

/** Replays training days: where the current run started, its training days, saved rest, and the best finished run. */
function walk(days: readonly string[], free: number, pauses: readonly StreakPause[], today: string): { start: string; trained: number; saved: number; best: number; segments: { start: string; end: string }[] } {
  let start = days[0] as string;
  let trained = 0;
  let saved: number = DAY_STREAK.startingSavedRest;
  let best = 0;
  const segments: { start: string; end: string }[] = [];
  const earn = () => {
    trained += 1;
    if (trained % DAY_STREAK.earnRestEvery === 0) saved = Math.min(DAY_STREAK.maxSavedRest, saved + 1);
  };
  earn();
  for (let i = 1; i < days.length; i++) {
    const prev = days[i - 1] as string;
    const day = days[i] as string;
    const extra = between(prev, day) - 1 - pausedDays(pauses, addDays(prev, 1), addDays(day, -1), today) - free;
    if (extra > 0 && extra <= saved) saved -= extra;
    else if (extra > 0) {
      best = Math.max(best, between(start, prev) + 1 - pausedDays(pauses, start, prev, today));
      segments.push({ start, end: prev });
      start = day;
      trained = 0;
      saved = DAY_STREAK.startingSavedRest;
    }
    earn();
  }
  return { start, trained, saved, best, segments };
}

/**
 * Every streak run, oldest first, from its first day to its last counted day. Runs that ended
 * stop at their last training day; the current one runs through today (or yesterday while today
 * is still open). Used to date streak achievements.
 */
export function streakRuns(trainingDays: readonly string[], weeklyDays: number | null | undefined, today: string, pauses: readonly StreakPause[] = []): { start: string; end: string }[] {
  const free = allowedRest(streakGoal(weeklyDays));
  const days = [...new Set(trainingDays)].filter((d) => d <= today).sort();
  if (days.length === 0) return [];
  const { start, saved, segments } = walk(days, free, pauses, today);
  const last = days[days.length - 1] as string;
  const restSoFar = last === today ? 0 : between(last, today) - 1 - pausedDays(pauses, addDays(last, 1), addDays(today, -1), today);
  const alive = restSoFar <= free + saved;
  const end = !alive ? last : last === today ? today : addDays(today, -1);
  return [...segments, { start, end: end < start ? start : end }];
}

/**
 * @param trainingDays local dates (YYYY-MM-DD) with at least one counted workout, any order
 * @param today today's local date
 */
export function dayStreak(trainingDays: readonly string[], weeklyDays: number | null | undefined, today: string, pauses: readonly StreakPause[] = []): DayStreak {
  const goal = streakGoal(weeklyDays);
  const free = allowedRest(goal);
  const days = [...new Set(trainingDays)].filter((d) => d <= today).sort();
  const empty: DayStreak = { goal, allowedRest: free, days: 0, trainedDays: 0, bestDays: 0, trainedToday: false, savedRest: DAY_STREAK.startingSavedRest, restLeft: 0, paused: pausedDays(pauses, today, today, today) > 0 };
  if (days.length === 0) return empty;

  const walked = walk(days, free, pauses, today);
  const { start, trained, saved } = walked;
  let best = walked.best;
  const last = days[days.length - 1] as string;
  const trainedToday = last === today;
  // Rest days already taken since the last workout, not counting today (today is still open).
  const restSoFar = trainedToday ? 0 : between(last, today) - 1 - pausedDays(pauses, addDays(last, 1), addDays(today, -1), today);
  const usable = free + saved;
  if (restSoFar > usable) {
    best = Math.max(best, between(start, last) + 1 - pausedDays(pauses, start, last, today));
    return { ...empty, bestDays: best };
  }
  // Rest beyond the free allowance is already spent from the saved days.
  const savedLeft = saved - Math.max(0, restSoFar - free);
  const through = trainedToday ? today : addDays(today, -1);
  const length = Math.max(1, between(start, through) + 1 - pausedDays(pauses, start, through, today));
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
    paused: empty.paused,
  };
}


/** Starts a pause today (no-op while one is open). Older pauses are kept for the history. */
export function startPause(pauses: readonly StreakPause[], today: string): StreakPause[] {
  if (pauses.some((p) => p.end == null)) return [...pauses];
  return [...pauses, { start: today, end: null }];
}

/**
 * Ends the open pause: today counts again. A pause started and ended the same day is removed.
 */
export function endPause(pauses: readonly StreakPause[], today: string): StreakPause[] {
  return pauses.flatMap((p) => {
    if (p.end != null) return [p];
    if (p.start >= today) return [];
    return [{ start: p.start, end: addDays(today, -1) }];
  });
}
