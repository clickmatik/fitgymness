/**
 * Workout history by month ("Historial") — session 79. Pure.
 * Weeks start on Monday. Dates are local calendar days (YYYY-MM-DD).
 */
import { localDateKey } from '@/features/nutrition/domain/dates';

export interface MonthKey {
  year: number;
  /** 0–11, as in Date. */
  month: number;
}

export function monthOf(date: Date): MonthKey {
  return { year: date.getFullYear(), month: date.getMonth() };
}

export function shiftMonth(m: MonthKey, delta: number): MonthKey {
  const d = new Date(m.year, m.month + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

export function sameMonth(a: MonthKey, b: MonthKey): boolean {
  return a.year === b.year && a.month === b.month;
}

/** Local start of the month and of the next month, as ISO timestamps (for the query). */
export function monthBounds(m: MonthKey): { fromIso: string; toIso: string } {
  return { fromIso: new Date(m.year, m.month, 1).toISOString(), toIso: new Date(m.year, m.month + 1, 1).toISOString() };
}

/** Calendar rows (Monday first); null = padding cell outside the month. */
export function monthGrid(m: MonthKey): (string | null)[][] {
  const first = new Date(m.year, m.month, 1);
  const days = new Date(m.year, m.month + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7; // Monday = 0
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= days; d++) cells.push(localDateKey(new Date(m.year, m.month, d)));
  while (cells.length % 7 !== 0) cells.push(null);
  const rows: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}

/** Workouts per local day. */
export function countByDay(sessions: readonly { startedAt: string }[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of sessions) {
    const key = localDateKey(new Date(s.startedAt));
    out.set(key, (out.get(key) ?? 0) + 1);
  }
  return out;
}

export interface MonthSummary {
  workouts: number;
  /** Distinct days with a workout. */
  activeDays: number;
  sets: number;
  /** Sum of durations of workouts with an end time (seconds). */
  totalSeconds: number;
}

export function monthSummary(sessions: readonly { startedAt: string; endedAt: string | null; setCount: number }[]): MonthSummary {
  let totalSeconds = 0;
  let sets = 0;
  for (const s of sessions) {
    sets += s.setCount;
    if (s.endedAt) totalSeconds += Math.max(0, Math.round((Date.parse(s.endedAt) - Date.parse(s.startedAt)) / 1000));
  }
  return { workouts: sessions.length, activeDays: countByDay(sessions).size, sets, totalSeconds };
}
