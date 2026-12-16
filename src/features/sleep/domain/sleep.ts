/**
 * Sleep log. Pure TS. One entry per night, keyed by the local date you woke up on.
 * Times are minutes after midnight as typed (local clock); the night may cross midnight.
 * Quality is the user's own feeling (1–5), optional. No scores and no judgement.
 */
import { minutesFromClock, sleepDurationMinutes } from '@/features/onboarding/domain/dailyRoutine';

export const SLEEP_QUALITIES = [1, 2, 3, 4, 5] as const;
export type SleepQuality = (typeof SLEEP_QUALITIES)[number];

/** Shortest and longest night we accept (catches typos like 23:00 → 22:00). */
export const SLEEP_MIN_MINUTES = 30;
export const SLEEP_MAX_MINUTES = 16 * 60;

export interface SleepLog {
  id: string;
  /** Local date of the morning you woke up (YYYY-MM-DD). */
  date: string;
  bedMinutes: number;
  wakeMinutes: number;
  quality: SleepQuality | null;
  updatedAt: string;
}

export const normalizeSleepQuality = (v: unknown): SleepQuality | null =>
  typeof v === 'number' && (SLEEP_QUALITIES as readonly number[]).includes(v) ? (v as SleepQuality) : null;

export type SleepError = 'bedEmpty' | 'bedInvalid' | 'wakeEmpty' | 'wakeInvalid' | 'tooShort' | 'tooLong';

export interface SleepDraft {
  bedMinutes: number;
  wakeMinutes: number;
  quality: SleepQuality | null;
  durationMinutes: number;
}

/** Validates typed times ("23:30", "7.05") and an optional quality. Errors are listed per field. */
export function validateSleep(bedText: string, wakeText: string, quality: SleepQuality | null): { ok: true; draft: SleepDraft } | { ok: false; errors: SleepError[] } {
  const errors: SleepError[] = [];
  const bed = minutesFromClock(bedText);
  const wake = minutesFromClock(wakeText);
  if (bed == null) errors.push('bedEmpty');
  else if (bed === 'invalid') errors.push('bedInvalid');
  if (wake == null) errors.push('wakeEmpty');
  else if (wake === 'invalid') errors.push('wakeInvalid');
  if (errors.length > 0 || typeof bed !== 'number' || typeof wake !== 'number') return { ok: false, errors };
  const duration = sleepDurationMinutes(bed, wake) ?? 0;
  if (duration < SLEEP_MIN_MINUTES) return { ok: false, errors: ['tooShort'] };
  if (duration > SLEEP_MAX_MINUTES) return { ok: false, errors: ['tooLong'] };
  return { ok: true, draft: { bedMinutes: bed, wakeMinutes: wake, quality: normalizeSleepQuality(quality), durationMinutes: duration } };
}

export const durationOf = (log: Pick<SleepLog, 'bedMinutes' | 'wakeMinutes'>): number => sleepDurationMinutes(log.bedMinutes, log.wakeMinutes) ?? 0;

/** Splits minutes into hours and minutes for display ("7 h 30 min"). */
export function hoursMinutes(total: number): { hours: number; minutes: number } {
  const m = Math.max(0, Math.round(total));
  return { hours: Math.floor(m / 60), minutes: m % 60 };
}

export interface SleepSummary {
  /** Nights with an entry. */
  nights: number;
  /** Average duration of the logged nights; null with none. Unlogged nights are not counted as zero. */
  averageMinutes: number | null;
  /** Average quality of the nights that have one; null with none. Rounded to one decimal. */
  averageQuality: number | null;
}

export function summarize(logs: readonly SleepLog[]): SleepSummary {
  if (logs.length === 0) return { nights: 0, averageMinutes: null, averageQuality: null };
  const total = logs.reduce((s, l) => s + durationOf(l), 0);
  const rated = logs.filter((l) => l.quality != null);
  return {
    nights: logs.length,
    averageMinutes: Math.round(total / logs.length),
    averageQuality: rated.length ? Math.round((rated.reduce((s, l) => s + (l.quality ?? 0), 0) / rated.length) * 10) / 10 : null,
  };
}

/**
 * Two devices may each log the same night offline. Keeps one entry per date: the most
 * recently updated (then the highest id, so the choice is stable everywhere).
 */
export function latestPerNight<T extends Pick<SleepLog, 'id' | 'date' | 'updatedAt'>>(logs: readonly T[]): T[] {
  const best = new Map<string, T>();
  for (const l of logs) {
    const cur = best.get(l.date);
    if (!cur || l.updatedAt > cur.updatedAt || (l.updatedAt === cur.updatedAt && l.id > cur.id)) best.set(l.date, l);
  }
  return [...best.values()].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}
