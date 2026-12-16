import { dateFromKey, isDateKey, localDateKey } from '@/features/nutrition/domain/dates';

/**
 * Editing when a finished workout happened (forgot to log it, or to press Finish).
 * All times are local wall-clock; stored as ISO UTC like every other timestamp.
 */

export const MAX_SESSION_MINUTES = 12 * 60;

export interface SessionTimesDraft {
  /** Local date (YYYY-MM-DD). */
  dateKey: string;
  /** Local start time as typed: "18:30", "8:05" or "18.30". */
  time: string;
  /** Duration in whole minutes; empty text = unknown (no end time). */
  duration: string;
}

export type SessionTimesError = 'date' | 'time' | 'duration' | 'future';

export type SessionTimesResult = { ok: true; startedAt: string; endedAt: string | null } | { ok: false; error: SessionTimesError };

/** "18:30" → { hours: 18, minutes: 30 }; null when not a valid 24-hour time. */
export function parseClock(text: string): { hours: number; minutes: number } | null {
  const m = /^\s*(\d{1,2})[:.](\d{2})\s*$/.exec(text);
  if (!m) return null;
  const hours = Number(m[1]);
  const minutes = Number(m[2]);
  if (hours > 23 || minutes > 59) return null;
  return { hours, minutes };
}

/** Pre-fills the editor from stored timestamps. */
export function draftFromSession(startedAt: string, endedAt: string | null): SessionTimesDraft {
  const start = new Date(startedAt);
  const time = `${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}`;
  const duration = endedAt ? String(Math.max(0, Math.round((Date.parse(endedAt) - start.getTime()) / 60_000))) : '';
  return { dateKey: localDateKey(start), time, duration };
}

/** Validates the draft and returns the new timestamps. Never in the future; duration 1 min – 12 h or unknown. */
export function resolveSessionTimes(draft: SessionTimesDraft, now: Date): SessionTimesResult {
  if (!isDateKey(draft.dateKey)) return { ok: false, error: 'date' };
  const clock = parseClock(draft.time);
  if (!clock) return { ok: false, error: 'time' };
  const day = dateFromKey(draft.dateKey);
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), clock.hours, clock.minutes);
  // DST gap (e.g. 02:30 on the spring-forward night) shifts the hour: reject rather than guess.
  if (start.getHours() !== clock.hours || start.getMinutes() !== clock.minutes) return { ok: false, error: 'time' };

  let endedAt: string | null = null;
  const durationText = draft.duration.trim();
  if (durationText !== '') {
    if (!/^\d+$/.test(durationText)) return { ok: false, error: 'duration' };
    const minutes = Number(durationText);
    if (minutes < 1 || minutes > MAX_SESSION_MINUTES) return { ok: false, error: 'duration' };
    endedAt = new Date(start.getTime() + minutes * 60_000).toISOString();
  }
  const latest = endedAt ? Date.parse(endedAt) : start.getTime();
  if (latest > now.getTime()) return { ok: false, error: 'future' };
  return { ok: true, startedAt: start.toISOString(), endedAt };
}
