/**
 * Power Level & Power XP (FITGYMNESS_MASTER §5.9). Pure, deterministic and versioned.
 *
 * The XP ledger is DERIVED from logged data every time (like records and achievements):
 * each event has a stable idempotency key `source:id:vN`, so the same workout can never
 * earn twice, and editing or deleting a workout corrects the total by itself.
 *
 * Safety rules: XP never depends on kilograms, volume or how big a jump was (a flat amount
 * per record, at most one per exercise per workout and a few per workout); a workout earns
 * the same however long or hard it was, and only once per day; rest days, deloads and breaks
 * never take XP away. Nothing about body weight or eating earns XP.
 */
import { POWER_ALGORITHM_VERSION, POWER_LEVELS, POWER_XP } from '@/config/powerLevel';
import type { DatedRecord } from '@/features/workouts/domain/records';
import { localDateKey } from '@/features/nutrition/domain/dates';

import { evaluateAchievements, qualifyingSessions, type AchievementId, type AchievementState, type VictoryInput } from './achievements';

export type XpSource = 'workout' | 'record' | 'achievement';

export interface XpEvent {
  /** Idempotency key: source, source id(s) and algorithm version. */
  key: string;
  source: XpSource;
  /** Local date the XP was earned. */
  date: string;
  xp: number;
  /** Workout the event comes from (workout and record events). */
  sessionId: string | null;
  exerciseId: string | null;
  achievementId: AchievementId | null;
}

export interface LevelInfo {
  level: number;
  totalXp: number;
  /** XP earned inside the current level. */
  xpIntoLevel: number;
  /** XP the current level needs in total; null at the top level. */
  xpForNextLevel: number | null;
}

export interface Victory {
  achievements: AchievementState[];
  events: XpEvent[];
  level: LevelInfo;
  algorithmVersion: number;
}

const v = `v${POWER_ALGORITHM_VERSION}`;
const dayKey = (iso: string) => localDateKey(new Date(iso));

/** XP needed to go from `level` to the next one. */
export function xpToNext(level: number): number {
  return POWER_LEVELS.levelBase + POWER_LEVELS.levelStep * (level - 1);
}

export function levelFromXp(totalXp: number): LevelInfo {
  const total = Math.max(0, Math.floor(totalXp));
  let level = 1;
  let remaining = total;
  while (level < POWER_LEVELS.maxLevel && remaining >= xpToNext(level)) {
    remaining -= xpToNext(level);
    level += 1;
  }
  return { level, totalXp: total, xpIntoLevel: remaining, xpForNextLevel: level >= POWER_LEVELS.maxLevel ? null : xpToNext(level) };
}

function workoutEvents(input: VictoryInput): XpEvent[] {
  const seenDays = new Set<string>();
  const out: XpEvent[] = [];
  for (const s of qualifyingSessions(input)) {
    const date = dayKey(s.startedAt);
    if (seenDays.has(date)) continue;
    seenDays.add(date);
    out.push({ key: `workout:${s.id}:${v}`, source: 'workout', date, xp: POWER_XP.workout, sessionId: s.id, exerciseId: null, achievementId: null });
  }
  return out;
}

function recordEvents(records: readonly DatedRecord[]): XpEvent[] {
  const bySession = new Map<string, DatedRecord[]>();
  for (const r of records) {
    if (r.firstTime) continue;
    const list = bySession.get(r.sessionId);
    if (list) list.push(r);
    else bySession.set(r.sessionId, [r]);
  }
  const out: XpEvent[] = [];
  for (const [sessionId, list] of bySession) {
    const exercises = [...new Set(list.map((r) => r.exerciseId))].sort().slice(0, POWER_XP.maxRecordsPerWorkout);
    const date = dayKey((list[0] as DatedRecord).date);
    for (const exerciseId of exercises) {
      out.push({ key: `record:${sessionId}:${exerciseId}:${v}`, source: 'record', date, xp: POWER_XP.record, sessionId, exerciseId, achievementId: null });
    }
  }
  return out;
}

/** Achievements, the XP ledger and the level, all from the same logged data. */
export function computeVictory(input: VictoryInput): Victory {
  const achievements = evaluateAchievements(input);
  const achievementEvents: XpEvent[] = achievements
    .filter((a) => a.unlockedOn)
    .map((a) => ({ key: `achievement:${a.id}:${v}`, source: 'achievement', date: a.unlockedOn as string, xp: POWER_XP.achievement, sessionId: null, exerciseId: null, achievementId: a.id }));
  const events = [...workoutEvents(input), ...recordEvents(input.records), ...achievementEvents].sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : a.key.localeCompare(b.key),
  );
  const total = events.reduce((sum, e) => sum + e.xp, 0);
  return { achievements, events, level: levelFromXp(total), algorithmVersion: POWER_ALGORITHM_VERSION };
}

export interface VictoryGain {
  xp: number;
  levelBefore: number;
  level: LevelInfo;
  /** Achievements unlocked by the change, in definition order. */
  newAchievements: AchievementId[];
  /** XP by source, for the explanation under the bar. */
  bySource: Record<XpSource, number>;
}

/** What changed between two states (e.g. without and with the workout just finished). */
export function victoryGain(before: Victory, after: Victory): VictoryGain {
  const beforeKeys = new Set(before.events.map((e) => e.key));
  const bySource: Record<XpSource, number> = { workout: 0, record: 0, achievement: 0 };
  for (const e of after.events) if (!beforeKeys.has(e.key)) bySource[e.source] += e.xp;
  const was = new Set(before.achievements.filter((a) => a.unlockedOn).map((a) => a.id));
  return {
    xp: Math.max(0, after.level.totalXp - before.level.totalXp),
    levelBefore: before.level.level,
    level: after.level,
    newAchievements: after.achievements.filter((a) => a.unlockedOn && !was.has(a.id)).map((a) => a.id),
    bySource,
  };
}
