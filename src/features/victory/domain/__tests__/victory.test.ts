import { POWER_XP } from '@/config/powerLevel';
import { addDays } from '@/features/nutrition/domain/dates';
import type { DatedRecord } from '@/features/workouts/domain/records';
import type { StatsSession, StatsSet } from '@/features/workouts/domain/stats';

import { evaluateAchievements, nextAchievements, recentAchievements, type VictoryInput } from '../achievements';
import { computeVictory, levelFromXp, victoryGain, xpToNext } from '../powerLevel';

// Local noon keeps every test on the intended local day in any time zone.
const at = (day: string) => `${day}T12:00:00`;
const session = (id: string, day: string): StatsSession => ({ id, startedAt: at(day), endedAt: at(day) });
const set = (sessionId: string, exerciseId = 'bench', setType: StatsSet['setType'] = 'working'): StatsSet => ({ sessionId, exerciseId, setType, weightKg: 50, reps: 5, completed: true });
const record = (sessionId: string, day: string, exerciseId = 'bench', extra: Partial<DatedRecord> = {}): DatedRecord => ({
  sessionId,
  date: at(day),
  exerciseId,
  type: 'max_weight',
  weightKg: null,
  previousValue: 50,
  newValue: 55,
  delta: 5,
  ...extra,
});
const empty: VictoryInput = { sessions: [], sets: [], records: [], diaryDays: [], waterDays: [], sleepNights: [], habitChecks: [] };

/** n workouts, one per `stepDays`, each with one counted set. */
function workouts(n: number, start = '2026-01-05', stepDays = 1): Pick<VictoryInput, 'sessions' | 'sets'> {
  const sessions = Array.from({ length: n }, (_, i) => session(`s${i}`, addDays(start, i * stepDays)));
  return { sessions, sets: sessions.map((s) => set(s.id)) };
}
const byId = (input: VictoryInput) => new Map(evaluateAchievements(input).map((a) => [a.id, a]));

describe('evaluateAchievements', () => {
  it('starts with everything locked and no progress', () => {
    const list = evaluateAchievements(empty);
    expect(list.every((a) => a.unlockedOn === null && a.progress === 0)).toBe(true);
  });

  it('unlocks workout milestones on the day the target was reached, and caps progress', () => {
    const a = byId({ ...empty, ...workouts(12) });
    expect(a.get('first_workout')).toMatchObject({ unlockedOn: '2026-01-05', progress: 1 });
    expect(a.get('workouts_10')).toMatchObject({ unlockedOn: '2026-01-14', progress: 10 });
    expect(a.get('workouts_25')).toMatchObject({ unlockedOn: null, progress: 12 });
  });

  it('never counts workouts without a counted set (warm-ups only or empty)', () => {
    const a = byId({ ...empty, sessions: [session('w', '2026-01-05'), session('e', '2026-01-06')], sets: [set('w', 'bench', 'warmup')] });
    expect(a.get('first_workout')?.progress).toBe(0);
  });

  it('counts different weeks without requiring them in a row (no streaks)', () => {
    // 4 workouts, 3 weeks apart: 4 different weeks, never consecutive.
    const a = byId({ ...empty, ...workouts(4, '2026-01-05', 21) });
    expect(a.get('active_weeks_4')).toMatchObject({ unlockedOn: '2026-03-09' });
  });

  it('full week needs 3 workouts in the same Monday–Sunday week', () => {
    // Sat, Sun, Mon, Tue: never 3 in one week.
    expect(byId({ ...empty, ...workouts(4, '2026-01-10') }).get('full_week')?.unlockedOn).toBeNull();
    // Mon, Tue, Wed.
    expect(byId({ ...empty, ...workouts(3, '2026-01-05') }).get('full_week')?.unlockedOn).toBe('2026-01-07');
  });

  it('comeback after 14 days or more, not after 13', () => {
    expect(byId({ ...empty, ...workouts(2, '2026-01-05', 13) }).get('comeback')?.unlockedOn).toBeNull();
    expect(byId({ ...empty, ...workouts(2, '2026-01-05', 14) }).get('comeback')?.unlockedOn).toBe('2026-01-19');
  });

  it('counts real records only, never first marks', () => {
    const a = byId({ ...empty, records: [record('s0', '2026-01-05', 'bench', { firstTime: true, delta: 0 })] });
    expect(a.get('first_record')?.unlockedOn).toBeNull();
    const b = byId({ ...empty, records: [record('s1', '2026-01-08')] });
    expect(b.get('first_record')?.unlockedOn).toBe('2026-01-08');
  });

  it('counts distinct exercises and counted sets', () => {
    const sessions = [session('a', '2026-01-05'), session('b', '2026-01-06')];
    const sets = [
      ...Array.from({ length: 6 }, (_, i) => set('a', `ex${i}`)),
      ...Array.from({ length: 6 }, (_, i) => set('b', `ex${i + 4}`)),
      set('b', 'ex99', 'warmup'),
    ];
    const a = byId({ ...empty, sessions, sets });
    expect(a.get('exercises_10')).toMatchObject({ progress: 10, unlockedOn: '2026-01-06' });
    expect(a.get('sets_100')?.progress).toBe(12);
  });

  it('counts wellbeing days once per day', () => {
    const days = Array.from({ length: 7 }, (_, i) => addDays('2026-02-01', i));
    const a = byId({ ...empty, diaryDays: [...days, days[0] as string], waterDays: days.slice(0, 6), sleepNights: days, habitChecks: [...days, ...days, ...days, ...days] });
    expect(a.get('diary_7')?.unlockedOn).toBe('2026-02-07');
    expect(a.get('water_7')).toMatchObject({ progress: 6, unlockedOn: null });
    expect(a.get('sleep_7')?.unlockedOn).toBe('2026-02-07');
    expect(a.get('habits_25')?.progress).toBe(25);
  });

  it('streak achievements count rest days and are dated when the run reached the length', () => {
    // Goal 3 (2 free rest days): Mon, Thu, Sun, Wed… every 3 days for 4 workouts → day 0..9.
    const input = { ...empty, ...workouts(4, '2026-01-05', 3), weeklyDays: 3, today: '2026-01-14' };
    expect(byId(input).get('streak_7')).toMatchObject({ unlockedOn: '2026-01-11', progress: 7 });
    expect(byId({ ...input, today: undefined }).get('streak_7')?.progress).toBe(0);
  });

  it('recent and next lists are ordered and limited', () => {
    const states = evaluateAchievements({ ...empty, ...workouts(10) });
    expect(recentAchievements(states, 2).map((a) => a.id)).toEqual(['workouts_10', 'full_week']);
    expect(nextAchievements(states, 1).map((a) => a.id)).toEqual(['active_weeks_4']); // 2 of 4 weeks = 50 %
  });
});

describe('Power Level', () => {
  it('levels follow the configured curve', () => {
    expect(levelFromXp(0)).toEqual({ level: 1, totalXp: 0, xpIntoLevel: 0, xpForNextLevel: xpToNext(1) });
    expect(levelFromXp(xpToNext(1))).toMatchObject({ level: 2, xpIntoLevel: 0 });
    expect(levelFromXp(xpToNext(1) + xpToNext(2) - 1)).toMatchObject({ level: 2, xpIntoLevel: xpToNext(2) - 1 });
    expect(levelFromXp(10_000_000).xpForNextLevel).toBeNull();
  });

  it('a workout earns XP once per day, with idempotent keys', () => {
    const input = { ...empty, sessions: [session('a', '2026-01-05'), session('b', '2026-01-05'), session('c', '2026-01-06')], sets: [set('a'), set('b'), set('c')] };
    const workoutsXp = computeVictory(input).events.filter((e) => e.source === 'workout');
    expect(workoutsXp.map((e) => e.key)).toEqual(['workout:a:v1', 'workout:c:v1']);
    expect(computeVictory(input)).toEqual(computeVictory(input)); // deterministic
  });

  it('records earn a flat amount, one per exercise per workout, capped per workout', () => {
    const records = [
      record('a', '2026-01-05', 'bench', { delta: 40 }), // a huge jump earns no more than a small one
      record('a', '2026-01-05', 'bench', { type: 'estimated_1rm' }),
      ...['e1', 'e2', 'e3', 'e4', 'e5'].map((ex) => record('a', '2026-01-05', ex)),
      record('a', '2026-01-05', 'first', { firstTime: true }),
    ];
    const events = computeVictory({ ...empty, records }).events.filter((e) => e.source === 'record');
    expect(events).toHaveLength(POWER_XP.maxRecordsPerWorkout);
    expect(events.every((e) => e.xp === POWER_XP.record)).toBe(true);
  });

  it('deleting a workout removes its XP (derived ledger corrects itself)', () => {
    const full = { ...empty, ...workouts(3) };
    const fewer = { ...empty, sessions: full.sessions.slice(0, 2), sets: full.sets.slice(0, 2) };
    expect(computeVictory(full).level.totalXp).toBeGreaterThan(computeVictory(fewer).level.totalXp);
  });

  it('victoryGain explains what a finished workout added', () => {
    const before = computeVictory({ ...empty, ...workouts(2) });
    const w = workouts(3);
    const after = computeVictory({ ...empty, ...w, records: [record('s2', '2026-01-07')] });
    const gain = victoryGain(before, after);
    expect(gain.bySource).toEqual({ workout: POWER_XP.workout, record: POWER_XP.record, achievement: 2 * POWER_XP.achievement });
    expect(gain.newAchievements).toEqual(['full_week', 'first_record']);
    expect(gain.xp).toBe(POWER_XP.workout + POWER_XP.record + 2 * POWER_XP.achievement);
  });
});
