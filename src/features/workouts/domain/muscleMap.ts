import { localDateKey } from '@/features/nutrition/domain/dates';
import { MUSCLE_GROUPS, type MuscleGroup } from '@/features/exercises/domain/types';
import { startOfWeek } from '@/lib/time';

import type { StatsSession, StatsSet } from './stats';
import type { SetType } from './types';

/**
 * Muscle map: counted sets per muscle and week, plus the last day each muscle was trained.
 * Pure and deterministic (`now` is passed in); weeks are Monday-based in local time.
 * Counted sets are the same as in the basic statistics (completed working / drop / failure sets of
 * completed workouts). A set counts 1 for each primary muscle of its exercise and, only when asked,
 * ½ for each secondary muscle that is not also primary. No targets and no "too little / too much":
 * a useful number of sets depends on the person.
 */

export const MUSCLE_MAP_WEEKS = [4, 8, 12] as const;
export type MuscleMapWeeks = (typeof MUSCLE_MAP_WEEKS)[number];

/** Muscles always shown as rows; `full_body` and `cardio` only when they have sets. */
const OPTIONAL_ROWS: ReadonlySet<MuscleGroup> = new Set(['full_body', 'cardio']);
const COUNTED: ReadonlySet<SetType> = new Set(['working', 'drop', 'failure']);
export const SECONDARY_WEIGHT = 0.5;

export interface ExerciseMuscles {
  primary: readonly MuscleGroup[];
  secondary: readonly MuscleGroup[];
}

export interface MuscleCell {
  /** Sets where this muscle is primary. */
  direct: number;
  /** Sets where this muscle is secondary only (counted ½ when secondaries are included). */
  secondary: number;
  /** The value drawn: direct, plus ½ × secondary when included. */
  value: number;
}

export interface MuscleRow {
  muscle: MuscleGroup;
  /** One cell per week, oldest first. */
  cells: MuscleCell[];
  /** Sum of the cell values in the period. */
  total: number;
  /** Local date (YYYY-MM-DD) of the latest workout that counted for this muscle, any time. */
  lastDate: string | null;
}

export interface MuscleMap {
  /** Local date keys of each week's Monday, oldest first. */
  weeks: string[];
  rows: MuscleRow[];
  /** Largest cell value (0 when nothing was trained in the period). */
  max: number;
  /** Counted sets in the period whose exercise is unknown on this device. */
  unknownSets: number;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function computeMuscleMap(input: {
  sessions: readonly StatsSession[];
  sets: readonly StatsSet[];
  musclesOf: (exerciseId: string) => ExerciseMuscles | null;
  weeks: number;
  includeSecondary: boolean;
  now: Date;
}): MuscleMap {
  const { now, musclesOf, includeSecondary } = input;
  const weekCount = Math.max(1, Math.floor(input.weeks));
  const firstWeek = startOfWeek(now);
  firstWeek.setDate(firstWeek.getDate() - 7 * (weekCount - 1));
  const weeks: string[] = [];
  for (let i = 0; i < weekCount; i++) {
    const d = new Date(firstWeek);
    d.setDate(d.getDate() + 7 * i);
    weeks.push(localDateKey(d));
  }
  const weekIndex = new Map(weeks.map((k, i) => [k, i]));

  const sessions = new Map<string, { week: number | null; date: string }>();
  for (const s of input.sessions) {
    const t = Date.parse(s.startedAt);
    if (!Number.isFinite(t) || t > now.getTime()) continue;
    const started = new Date(t);
    sessions.set(s.id, { week: weekIndex.get(localDateKey(startOfWeek(started))) ?? null, date: localDateKey(started) });
  }

  const empty = (): MuscleCell => ({ direct: 0, secondary: 0, value: 0 });
  const cells = new Map<MuscleGroup, MuscleCell[]>(MUSCLE_GROUPS.map((m) => [m, weeks.map(empty)]));
  const lastDate = new Map<MuscleGroup, string>();
  let unknownSets = 0;

  for (const set of input.sets) {
    const session = sessions.get(set.sessionId);
    if (!session || !set.completed || !COUNTED.has(set.setType)) continue;
    const m = musclesOf(set.exerciseId);
    const primary = new Set(m?.primary ?? []);
    if (primary.size === 0) {
      if (session.week != null) unknownSets += 1;
      continue;
    }
    const secondary = includeSecondary ? new Set((m?.secondary ?? []).filter((x) => !primary.has(x))) : new Set<MuscleGroup>();
    for (const muscle of [...primary, ...secondary]) {
      const prev = lastDate.get(muscle);
      if (!prev || session.date > prev) lastDate.set(muscle, session.date);
    }
    if (session.week == null) continue;
    for (const muscle of primary) {
      const cell = cells.get(muscle)?.[session.week];
      if (cell) cell.direct += 1;
    }
    // Secondary sets are tallied even when not drawn, so the detail can say how many there were.
    for (const muscle of (m?.secondary ?? []).filter((x) => !primary.has(x))) {
      const cell = cells.get(muscle)?.[session.week];
      if (cell) cell.secondary += 1;
    }
  }

  let max = 0;
  const rows: MuscleRow[] = [];
  for (const muscle of MUSCLE_GROUPS) {
    const row = (cells.get(muscle) ?? []).map((c) => ({ ...c, value: round1(c.direct + (includeSecondary ? c.secondary * SECONDARY_WEIGHT : 0)) }));
    const total = round1(row.reduce((sum, c) => sum + c.value, 0));
    const last = lastDate.get(muscle) ?? null;
    if (OPTIONAL_ROWS.has(muscle) && total === 0 && last == null) continue;
    for (const c of row) max = Math.max(max, c.value);
    rows.push({ muscle, cells: row, total, lastDate: last });
  }
  return { weeks, rows, max, unknownSets };
}

/**
 * Colour step of a cell, 0 (nothing) to 4 (the most in this map). Relative to the map's own
 * maximum: it compares weeks and muscles with each other, never with a target.
 */
export function heatLevel(value: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (value <= 0 || max <= 0) return 0;
  const f = value / max;
  if (f > 0.75) return 4;
  if (f > 0.5) return 3;
  if (f > 0.25) return 2;
  return 1;
}

/** Whole days from the local date `from` to `to` (YYYY-MM-DD), DST-safe. */
export function daysSince(from: string, to: string): number {
  const ms = (k: string) => Date.UTC(Number(k.slice(0, 4)), Number(k.slice(5, 7)) - 1, Number(k.slice(8, 10)));
  return Math.round((ms(to) - ms(from)) / 86_400_000);
}
