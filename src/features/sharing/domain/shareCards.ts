/**
 * What goes on a shareable image. Pure. Only real, already-logged numbers are shown, and a
 * stat that is zero or unknown is left out rather than shown as 0. Never body weight,
 * measurements, calories or food: the cards are about training and consistency.
 */
import type { WeekSummary } from '@/features/wellbeing/domain/weekSummary';
import type { DayStreak } from '@/features/victory/domain/streak';

export type ShareStatKey = 'workouts' | 'minutes' | 'sets' | 'habits' | 'streakDays' | 'records' | 'duration' | 'volume' | 'xp' | 'level';

export interface ShareStat {
  key: ShareStatKey;
  /** Already formatted for display except plain counts, which the screen formats. */
  value: number;
}

/** Stats for the "my week" card (training and consistency only). */
export function weekShareStats(summary: WeekSummary, streak: DayStreak | null): ShareStat[] {
  const stats: ShareStat[] = [
    { key: 'workouts', value: summary.workouts.count },
    { key: 'minutes', value: summary.workouts.minutes },
    { key: 'sets', value: summary.workouts.sets },
    { key: 'habits', value: summary.habits.done + summary.habits.extra },
    { key: 'streakDays', value: streak?.days ?? 0 },
  ];
  return stats.filter((s) => s.value > 0).slice(0, 4);
}

export interface WorkoutShareInput {
  durationSeconds: number | null;
  sets: number;
  volumeKg: number;
  records: number;
  xp: number | null;
}

/** Stats for a finished workout card. */
export function workoutShareStats(w: WorkoutShareInput): ShareStat[] {
  const stats: ShareStat[] = [
    { key: 'duration', value: w.durationSeconds ?? 0 },
    { key: 'sets', value: w.sets },
    { key: 'volume', value: w.volumeKg },
    { key: 'records', value: w.records },
    { key: 'xp', value: w.xp ?? 0 },
  ];
  return stats.filter((s) => s.value > 0).slice(0, 4);
}

/** A safe file name: fitgymness-<kind>-<date>.png (no names or personal data). */
export function shareFileName(kind: 'achievement' | 'week' | 'workout', dateKey: string): string {
  const safe = /^\d{4}-\d{2}-\d{2}$/.test(dateKey) ? dateKey : 'today';
  return `fitgymness-${kind}-${safe}.png`;
}
