/**
 * Fitgymness Victory (FITGYMNESS_MASTER §5.10): personal achievements.
 * Pure and deterministic. Achievements are DERIVED from data the user already logged
 * (like personal records), never stored: editing or deleting a workout, or syncing
 * another device, updates them automatically and nothing can be unlocked twice.
 * No streaks and nothing counted as missed: weeks need not be in a row.
 */
import { isCountedSet } from '@/features/workouts/domain/calculations';
import type { DatedRecord } from '@/features/workouts/domain/records';
import type { StatsSession, StatsSet } from '@/features/workouts/domain/stats';
import { addDays, dateFromKey, localDateKey } from '@/features/nutrition/domain/dates';
import { pausedDays, streakRuns, type StreakPause } from './streak';
import { weekStartKey } from '@/features/habits/domain/habits';

export type AchievementCategory = 'training' | 'strength' | 'wellbeing';

type Metric =
  | 'workouts'
  | 'fullWeeks'
  | 'activeWeeks'
  | 'comebacks'
  | 'streakDays'
  | 'records'
  | 'exercises'
  | 'sets'
  | 'diaryDays'
  | 'waterDays'
  | 'habitChecks'
  | 'sleepNights';

export const ACHIEVEMENTS = [
  { id: 'first_workout', category: 'training', metric: 'workouts', target: 1 },
  { id: 'workouts_10', category: 'training', metric: 'workouts', target: 10 },
  { id: 'workouts_25', category: 'training', metric: 'workouts', target: 25 },
  { id: 'workouts_50', category: 'training', metric: 'workouts', target: 50 },
  { id: 'workouts_100', category: 'training', metric: 'workouts', target: 100 },
  { id: 'workouts_250', category: 'training', metric: 'workouts', target: 250 },
  { id: 'full_week', category: 'training', metric: 'fullWeeks', target: 1 },
  { id: 'active_weeks_4', category: 'training', metric: 'activeWeeks', target: 4 },
  { id: 'active_weeks_12', category: 'training', metric: 'activeWeeks', target: 12 },
  { id: 'active_weeks_26', category: 'training', metric: 'activeWeeks', target: 26 },
  { id: 'active_weeks_52', category: 'training', metric: 'activeWeeks', target: 52 },
  { id: 'comeback', category: 'training', metric: 'comebacks', target: 1 },
  { id: 'streak_7', category: 'training', metric: 'streakDays', target: 7 },
  { id: 'streak_30', category: 'training', metric: 'streakDays', target: 30 },
  { id: 'streak_100', category: 'training', metric: 'streakDays', target: 100 },
  { id: 'first_record', category: 'strength', metric: 'records', target: 1 },
  { id: 'records_10', category: 'strength', metric: 'records', target: 10 },
  { id: 'records_50', category: 'strength', metric: 'records', target: 50 },
  { id: 'records_100', category: 'strength', metric: 'records', target: 100 },
  { id: 'exercises_10', category: 'strength', metric: 'exercises', target: 10 },
  { id: 'exercises_25', category: 'strength', metric: 'exercises', target: 25 },
  { id: 'sets_100', category: 'strength', metric: 'sets', target: 100 },
  { id: 'sets_1000', category: 'strength', metric: 'sets', target: 1000 },
  { id: 'diary_7', category: 'wellbeing', metric: 'diaryDays', target: 7 },
  { id: 'diary_30', category: 'wellbeing', metric: 'diaryDays', target: 30 },
  { id: 'water_7', category: 'wellbeing', metric: 'waterDays', target: 7 },
  { id: 'water_30', category: 'wellbeing', metric: 'waterDays', target: 30 },
  { id: 'habits_25', category: 'wellbeing', metric: 'habitChecks', target: 25 },
  { id: 'habits_100', category: 'wellbeing', metric: 'habitChecks', target: 100 },
  { id: 'sleep_7', category: 'wellbeing', metric: 'sleepNights', target: 7 },
  { id: 'sleep_30', category: 'wellbeing', metric: 'sleepNights', target: 30 },
] as const satisfies readonly { id: string; category: AchievementCategory; metric: Metric; target: number }[];

export type AchievementId = (typeof ACHIEVEMENTS)[number]['id'];

/** Days without training after which a workout counts as a comeback. */
export const COMEBACK_GAP_DAYS = 14;
/** Workouts in one Monday–Sunday week for "full week". */
export const FULL_WEEK_WORKOUTS = 3;

export interface VictoryInput {
  /** Completed workouts. */
  sessions: readonly StatsSession[];
  /** Their completed sets (only counted sets — working, drop, failure — are used). */
  sets: readonly StatsSet[];
  /** Every record the user has had (recordTimeline over all exercises); first marks are ignored. */
  records: readonly DatedRecord[];
  /** Local dates with at least one diary entry / water log / sleep log. */
  diaryDays: readonly string[];
  waterDays: readonly string[];
  sleepNights: readonly string[];
  /** One local date per habit ticked on a day. */
  habitChecks: readonly string[];
  /** Profile training days per week (streak rest allowance) and today's local date. Without `today` streaks are not evaluated. */
  weeklyDays?: number | null;
  today?: string;
  /** Streak pauses (holidays, illness…). */
  pauses?: readonly StreakPause[];
}

export interface AchievementState {
  id: AchievementId;
  category: AchievementCategory;
  target: number;
  /** How far the user is, capped at the target. */
  progress: number;
  /** Local date it was reached, or null while locked. */
  unlockedOn: string | null;
}

const dayKey = (iso: string) => localDateKey(new Date(iso));
const daysBetween = (a: string, b: string) => Math.round((dateFromKey(b).getTime() - dateFromKey(a).getTime()) / 86_400_000);

/** Completed workouts with at least one counted set, oldest first (empty workouts never count). */
export function qualifyingSessions(input: Pick<VictoryInput, 'sessions' | 'sets'>): StatsSession[] {
  const withSets = new Set(input.sets.filter((s) => isCountedSet(s)).map((s) => s.sessionId));
  return input.sessions
    .filter((s) => withSets.has(s.id))
    .sort((a, b) => (a.startedAt < b.startedAt ? -1 : a.startedAt > b.startedAt ? 1 : a.id.localeCompare(b.id)));
}

/** For each metric, the local date of every event that counts, oldest first. */
function metricEvents(input: VictoryInput): Record<Metric, string[]> {
  const sessions = qualifyingSessions(input);
  const sessionDays = sessions.map((s) => dayKey(s.startedAt));
  const dayOfSession = new Map(sessions.map((s, i) => [s.id, sessionDays[i] as string]));

  const perWeek = new Map<string, number>();
  const fullWeeks: string[] = [];
  const activeWeeks: string[] = [];
  const comebacks: string[] = [];
  sessionDays.forEach((day, i) => {
    const week = weekStartKey(day);
    const count = (perWeek.get(week) ?? 0) + 1;
    perWeek.set(week, count);
    if (count === 1) activeWeeks.push(day);
    if (count === FULL_WEEK_WORKOUTS) fullWeeks.push(day);
    const prev = sessionDays[i - 1];
    if (prev && daysBetween(prev, day) >= COMEBACK_GAP_DAYS) comebacks.push(day);
  });

  const sets: string[] = [];
  const counted = input.sets.filter((s) => isCountedSet(s) && dayOfSession.has(s.sessionId));
  for (const s of counted) sets.push(dayOfSession.get(s.sessionId) as string);
  const firstDayOfExercise = new Map<string, string>();
  for (const s of counted) {
    const day = dayOfSession.get(s.sessionId) as string;
    const cur = firstDayOfExercise.get(s.exerciseId);
    if (!cur || day < cur) firstDayOfExercise.set(s.exerciseId, day);
  }
  const exercises = [...firstDayOfExercise.values()];

  // streakDays[n − 1] = first day any streak run reached n days.
  const streakDays: string[] = [];
  if (input.today) {
    const pauses = input.pauses ?? [];
    for (const run of streakRuns(sessionDays, input.weeklyDays, input.today, pauses)) {
      // Walk the run's days, skipping paused ones: the n-th counted day reaches length n.
      let n = 0;
      for (let day = run.start; day <= run.end; day = addDays(day, 1)) {
        if (pausedDays(pauses, day, day, input.today) > 0) continue;
        n += 1;
        const cur = streakDays[n - 1];
        if (!cur || day < cur) streakDays[n - 1] = day;
      }
    }
  }

  const records = input.records.filter((r) => !r.firstTime).map((r) => dayKey(r.date));
  const uniq = (days: readonly string[]) => [...new Set(days)];
  const sorted = (days: string[]) => days.sort();
  return {
    workouts: sessionDays,
    fullWeeks,
    activeWeeks,
    comebacks,
    streakDays,
    records: sorted(records),
    exercises: sorted(exercises),
    sets: sorted(sets),
    diaryDays: sorted(uniq(input.diaryDays)),
    waterDays: sorted(uniq(input.waterDays)),
    sleepNights: sorted(uniq(input.sleepNights)),
    habitChecks: sorted([...input.habitChecks]),
  };
}

/** Every achievement with its progress and, when reached, the day it was reached. */
export function evaluateAchievements(input: VictoryInput): AchievementState[] {
  const events = metricEvents(input);
  return ACHIEVEMENTS.map((a) => {
    const list = events[a.metric];
    return {
      id: a.id,
      category: a.category,
      target: a.target,
      progress: Math.min(list.length, a.target),
      unlockedOn: list.length >= a.target ? (list[a.target - 1] as string) : null,
    };
  });
}

/** Unlocked achievements, newest first (on the same day, the later definition first: records after the first workout). */
export function recentAchievements(states: readonly AchievementState[], limit = 3): AchievementState[] {
  const order = new Map(ACHIEVEMENTS.map((a, i) => [a.id as string, i]));
  return states
    .filter((s) => s.unlockedOn)
    .sort((a, b) => ((a.unlockedOn as string) < (b.unlockedOn as string) ? 1 : (a.unlockedOn as string) > (b.unlockedOn as string) ? -1 : (order.get(b.id) ?? 0) - (order.get(a.id) ?? 0)))
    .slice(0, limit);
}

/** Locked achievements closest to being reached (by share of the target), for "next up". */
export function nextAchievements(states: readonly AchievementState[], limit = 3): AchievementState[] {
  return states
    .filter((s) => !s.unlockedOn)
    .map((s, i) => ({ s, i, share: s.progress / s.target }))
    .sort((a, b) => b.share - a.share || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.s);
}
