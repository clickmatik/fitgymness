import { EMPTY_PREFERENCES } from '@/features/onboarding/domain/profile';
import type { Routine } from '@/features/routines/domain/types';
import type { WeekSummary } from '@/features/wellbeing/domain/weekSummary';

import { assignRoutineRefs, buildCoachContext, COACH_CONTEXT_MAX_CHARS, COACH_CONTEXT_MAX_ROUTINES, type CoachContextInput } from '../context';
import { appendMessages, COACH_MAX_MESSAGE_CHARS, COACH_MAX_STORED, COACH_MAX_TURNS, turnsForRequest, validateDraft, type CoachMessage } from '../conversation';
import { parseProposal, proposalMemory, proposalToDraft, proposalToRoutineUpdate, routineToDraft } from '../proposal';
import { coachOutcome } from '../response';

const week: WeekSummary = {
  weekStart: '2026-12-14',
  weekEnd: '2026-12-20',
  daysSoFar: 5,
  workouts: { count: 2, sets: 30, minutes: 110 },
  nutrition: { daysLogged: 3 },
  water: { daysLogged: 2, averageMl: 1750, daysAtGoal: null },
  habits: { active: 2, done: 4, planned: 6, extra: 0 },
  sleep: { nights: 3, averageMinutes: 445, averageQuality: null },
  empty: false,
};

const base: CoachContextInput = {
  locale: 'es',
  today: '2026-12-18',
  age: 31,
  preferences: { ...EMPTY_PREFERENCES, goals: ['strength', 'muscle'], experience: 'intermediate', weeklyDays: 4, equipment: ['barbell', 'dumbbell'], limitations: '  me molesta   la rodilla ' },
  wellbeingMode: false,
  week,
  recentWorkouts: [{ name: 'Pierna', startedAt: '2026-12-17T18:00:00.000Z', endedAt: '2026-12-17T19:05:00.000Z', exerciseCount: 5, setCount: 18, volumeKg: 6200.4 }],
};

describe('buildCoachContext', () => {
  it('summarises only what is known', () => {
    const text = buildCoachContext(base);
    expect(text).toContain('Edad: 31');
    expect(text).toContain('Objetivos: strength, muscle');
    expect(text).toContain('Material: barbell, dumbbell');
    expect(text).toContain('Limitaciones que indicó: "me molesta la rodilla"');
    expect(text).toContain('2 entrenos (30 series, 110 min)');
    expect(text).toContain('media en cama 7 h 25 min');
    expect(text).toContain('- 2026-12-17 "Pierna": 5 ejercicios, 18 series, 65 min, volumen 6200 kg');
    expect(text).not.toContain('Minutos por sesión');
    expect(text).not.toContain('Alimentación');
    expect(text).not.toContain('Modo bienestar');
  });

  it('says when there are no workouts and skips an empty week', () => {
    const text = buildCoachContext({ ...base, locale: 'en', age: null, week: { ...week, empty: true }, recentWorkouts: [], wellbeingMode: true });
    expect(text).toContain('Recent workouts: No finished workouts yet');
    expect(text).toContain('Wellbeing mode on');
    expect(text).not.toContain('This week');
    expect(text).not.toContain('Age');
  });

  it('stays within the server limit', () => {
    const many = Array.from({ length: 50 }, (_, i) => ({ ...base.recentWorkouts[0]!, name: `W${i} ${'x'.repeat(80)}` }));
    const text = buildCoachContext({ ...base, preferences: { ...base.preferences, limitations: 'y'.repeat(5000) }, recentWorkouts: many });
    expect(text.length).toBeLessThanOrEqual(COACH_CONTEXT_MAX_CHARS);
    expect(text.split('\n').filter((l) => l.startsWith('- '))).toHaveLength(8);
  });
});

const msg = (role: 'user' | 'assistant', text: string, extra: Partial<CoachMessage> = {}): CoachMessage => ({ id: `${role}-${text}`, role, text, createdAt: '2026-12-18T10:00:00Z', ...extra });

describe('conversation', () => {
  it('validates drafts', () => {
    expect(validateDraft('  ')).toBe('empty');
    expect(validateDraft('x'.repeat(COACH_MAX_MESSAGE_CHARS + 1))).toBe('tooLong');
    expect(validateDraft(' hola ')).toBeNull();
  });

  it('builds alternating turns ending with the new text', () => {
    expect(turnsForRequest([msg('user', 'a'), msg('assistant', 'b')], ' c ')).toEqual([
      { role: 'user', text: 'a' },
      { role: 'assistant', text: 'b' },
      { role: 'user', text: 'c' },
    ]);
  });

  it('drops simulated replies and unanswered messages', () => {
    const history = [msg('user', 'a'), msg('assistant', 'fake', { simulated: true }), msg('user', 'b'), msg('assistant', 'real'), msg('user', 'failed')];
    expect(turnsForRequest(history, 'c')).toEqual([
      { role: 'user', text: 'b' },
      { role: 'assistant', text: 'real' },
      { role: 'user', text: 'c' },
    ]);
  });

  it('keeps at most the latest turns and starts with the user', () => {
    const history = Array.from({ length: 40 }, (_, i) => msg(i % 2 ? 'assistant' : 'user', `m${i}`));
    const turns = turnsForRequest(history, 'new');
    expect(turns.length).toBeLessThanOrEqual(COACH_MAX_TURNS);
    expect(turns[0]?.role).toBe('user');
    expect(turns[turns.length - 1]).toEqual({ role: 'user', text: 'new' });
  });

  it('trims stored history', () => {
    const history = Array.from({ length: COACH_MAX_STORED }, (_, i) => msg('user', `m${i}`));
    const out = appendMessages(history, msg('assistant', 'last'));
    expect(out).toHaveLength(COACH_MAX_STORED);
    expect(out[0]?.text).toBe('m1');
    expect(out[out.length - 1]?.text).toBe('last');
  });
});

describe('coachOutcome', () => {
  it('reads a reply', () => {
    expect(coachOutcome(200, { reply: ' Hola ', simulated: true, plan: 'free', remaining: { today: 4, month: 9 } })).toEqual({ ok: true, reply: 'Hola', simulated: true, plan: 'free', remaining: { today: 4, month: 9 }, proposal: null });
    expect(coachOutcome(200, { reply: '' })).toEqual({ ok: false, error: 'invalid' });
    expect(coachOutcome(200, { reply: 'x', remaining: { today: -1, month: 2 } })).toMatchObject({ ok: true, plan: 'free', simulated: false, remaining: null });
  });

  it('maps errors', () => {
    expect(coachOutcome(401, {})).toEqual({ ok: false, error: 'signedOut' });
    expect(coachOutcome(403, { error: 'no_consent' })).toEqual({ ok: false, error: 'noConsent' });
    expect(coachOutcome(404, null)).toEqual({ ok: false, error: 'notDeployed' });
    expect(coachOutcome(429, { error: 'over_monthly', plan: 'pro', remaining: { today: 0, month: 0 } })).toEqual({ ok: false, error: 'quotaMonthly', plan: 'pro', remaining: { today: 0, month: 0 } });
    expect(coachOutcome(429, { error: 'over_daily' })).toMatchObject({ error: 'quotaDaily', plan: 'free' });
    expect(coachOutcome(409, {})).toEqual({ ok: false, error: 'invalid' });
    expect(coachOutcome(502, { error: 'ai_unavailable' })).toEqual({ ok: false, error: 'unavailable' });
  });
});

describe('proposals', () => {
  const raw = {
    name: ' Pierna ',
    notes: 'Calienta 5 min',
    exercises: [
      { exerciseId: 'back_squat', sets: 4, repMin: 6, repMax: 8, restSeconds: 150, notes: '' },
      { exerciseId: 'unknown_x', sets: 3 },
      { exerciseId: 'plank', sets: 30, repMin: null, repMax: null, restSeconds: 5 },
    ],
  };
  const known = (id: string) => id !== 'unknown_x';

  it('keeps only known exercises with editor limits', () => {
    expect(parseProposal(raw, known)).toEqual({
      name: 'Pierna',
      notes: 'Calienta 5 min',
      exercises: [
        { exerciseId: 'back_squat', sets: 4, repMin: 6, repMax: 8, restSeconds: 150, notes: '' },
        { exerciseId: 'plank', sets: 10, repMin: null, repMax: null, restSeconds: null, notes: '' },
      ],
    });
    expect(parseProposal({ name: 'X', exercises: [{ exerciseId: 'unknown_x', sets: 3 }] }, known)).toBeNull();
    expect(parseProposal(undefined, known)).toBeNull();
  });

  it('becomes an unsaved routine draft', () => {
    let n = 0;
    const draft = proposalToDraft(parseProposal(raw, known)!, () => `id${++n}`);
    expect(draft).toMatchObject({ id: null, name: 'Pierna', notes: 'Calienta 5 min', weekdays: 0, folder: '' });
    expect(draft.exercises.map((e) => [e.id, e.exerciseId, e.position, e.targetSets, e.repMin, e.repMax, e.restSeconds, e.supersetId])).toEqual([
      ['id1', 'back_squat', 0, 4, 6, 8, 150, null],
      ['id2', 'plank', 1, 10, null, null, null, null],
    ]);
  });

  it('is remembered in later turns with the user decision', () => {
    const p = parseProposal(raw, known)!;
    const turns = turnsForRequest([msg('user', 'rutina'), msg('assistant', 'Toma', { proposal: p, proposalStatus: 'rejected' })], 'otra');
    expect(turns[1]?.text).toBe('Toma\n[Routine proposed: "Pierna" — back_squat 4x6-8, plank 10 sets — user rejected it]');
    expect(proposalMemory(p, 'accepted')).toContain('user accepted and saved it');
  });

  it('comes with the reply', () => {
    const out = coachOutcome(200, { reply: 'Toma', proposal: raw }, known);
    expect(out.ok && out.proposal?.exercises).toHaveLength(2);
    expect(coachOutcome(200, { reply: 'Hola' })).toMatchObject({ ok: true, proposal: null });
  });
});

describe('changes to saved routines', () => {
  const routine = (id: string, weekdays: number, updatedAt: string) => ({ id, name: `Rutina ${id}`, weekdays, updatedAt });

  it('gives references to today’s routines first, then the most recently updated', () => {
    // 2026-12-18 is a Friday: weekday index 4 (bit 16).
    const refs = assignRoutineRefs([routine('a', 0, '2026-12-10'), routine('b', 16, '2026-12-01'), routine('c', 0, '2026-12-15')], 4);
    expect(refs.map((r) => [r.ref, r.id, r.plannedToday])).toEqual([
      ['R1', 'b', true],
      ['R2', 'c', false],
      ['R3', 'a', false],
    ]);
    const many = Array.from({ length: 20 }, (_, i) => routine(`r${i}`, 0, `2026-12-${String(i + 1).padStart(2, '0')}`));
    expect(assignRoutineRefs(many, 0)).toHaveLength(COACH_CONTEXT_MAX_ROUTINES);
  });

  it('lists saved routines in the summary with their references, never their ids', () => {
    const text = buildCoachContext({
      ...base,
      routines: [
        {
          ref: 'R1',
          name: 'Pierna',
          plannedToday: true,
          exercises: [
            { exerciseId: 'back_squat', sets: 4, repMin: 6, repMax: 8 },
            { exerciseId: 'plank', sets: 3, repMin: null, repMax: null },
          ],
        },
      ],
    });
    expect(text).toContain('Rutinas guardadas');
    expect(text).toContain('- R1 "Pierna" (toca hoy): back_squat 4x6-8, plank 3');
  });

  it('applies a proposal to a saved routine, keeping its name, days, folder and matching row ids', () => {
    const current: Routine = {
      id: 'r1',
      name: 'Pierna',
      notes: 'Calentar',
      weekdays: 5,
      folder: 'Fuerza',
      updatedAt: '2026-12-01',
      exercises: [
        { id: 'row-1', exerciseId: 'back_squat', position: 0, targetSets: 4, repMin: 5, repMax: 5, restSeconds: 180, notes: '', supersetId: null },
        { id: 'row-2', exerciseId: 'leg_press', position: 1, targetSets: 3, repMin: 10, repMax: 12, restSeconds: null, notes: '', supersetId: 's1' },
      ],
    };
    const p = {
      name: 'Pierna suave',
      notes: '',
      exercises: [
        { exerciseId: 'goblet_squat', sets: 3, repMin: 10, repMax: 12, restSeconds: 90, notes: '' },
        { exerciseId: 'back_squat', sets: 3, repMin: 8, repMax: 8, restSeconds: 120, notes: 'ligero' },
      ],
    };
    let n = 0;
    const draft = proposalToRoutineUpdate(p, current, () => `new-${++n}`);
    expect(draft).toMatchObject({ id: 'r1', name: 'Pierna', notes: 'Calentar', weekdays: 5, folder: 'Fuerza' });
    expect(draft.exercises.map((e) => [e.id, e.exerciseId, e.position, e.targetSets, e.supersetId])).toEqual([
      ['new-1', 'goblet_squat', 0, 3, null],
      ['row-1', 'back_squat', 1, 3, null],
    ]);
    expect(routineToDraft(current)).toEqual({ id: 'r1', name: 'Pierna', notes: 'Calentar', weekdays: 5, folder: 'Fuerza', exercises: current.exercises });
  });

  it('keeps only valid routine references from the server and tells the coach what happened', () => {
    const raw = { name: 'X', exercises: [{ exerciseId: 'plank', sets: 2 }] };
    expect(parseProposal({ ...raw, replacesRoutine: 'R2' }, () => true)?.replacesRoutine).toBe('R2');
    expect(parseProposal({ ...raw, replacesRoutine: 'some-uuid' }, () => true)).not.toHaveProperty('replacesRoutine');
    const p = parseProposal(raw, () => true)!;
    expect(proposalMemory(p, 'accepted', { routineId: 'r1', name: 'Pierna' })).toContain('Changes proposed to routine "Pierna"');
    expect(proposalMemory(p, 'rejected', { routineId: 'r1', name: 'Pierna' })).toContain('user rejected the changes');
  });
});

describe('weekly report context', () => {
  it('adds last week for comparisons and leaves out empty weeks', () => {
    const lastWeek: WeekSummary = { ...week, weekStart: '2026-12-07', weekEnd: '2026-12-13', daysSoFar: 7, workouts: { count: 3, sets: 45, minutes: 170 } };
    const text = buildCoachContext({ ...base, lastWeek });
    expect(text).toContain('Semana pasada (completa): 3 entrenos (45 series, 170 min)');
    expect(text.indexOf('Esta semana')).toBeLessThan(text.indexOf('Semana pasada'));
    expect(buildCoachContext({ ...base, lastWeek: { ...lastWeek, empty: true } })).not.toContain('Semana pasada');
    expect(buildCoachContext({ ...base, locale: 'en', lastWeek })).toContain('Last week (full): 3 workouts');
    expect(buildCoachContext({ ...base, wellbeingMode: true, lastWeek })).not.toContain('Semana pasada');
  });
});
