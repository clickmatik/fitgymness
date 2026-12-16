import { base64UrlEncode } from '@/lib/base64url';
import { utf8Encode } from '@/lib/encryptedStorage';

import { decodeShareCode, encodeShareCode, SHARE_EXERCISES_MAX, SHARE_PREFIX } from '../shareCode';
import type { RoutineExercise } from '../types';

let n = 0;
const known = new Set(['back_squat', 'leg_press', 'plank', 'leg_curl']);
const opts = { isKnownExercise: (id: string) => known.has(id), newId: () => `new-${++n}`, fallbackName: 'Rutina' };
const ex = (exerciseId: string, extra: Partial<RoutineExercise> = {}): RoutineExercise => ({
  id: `old-${exerciseId}`,
  exerciseId,
  position: 0,
  targetSets: 3,
  repMin: 8,
  repMax: 12,
  restSeconds: 120,
  notes: '',
  supersetId: null,
  ...extra,
});
const raw = (payload: unknown) => SHARE_PREFIX + base64UrlEncode(utf8Encode(JSON.stringify(payload)));

describe('share codes', () => {
  it('round-trips a routine with new ids, supersets and accents', () => {
    const routine = {
      name: 'Pierna · fuerza ñ',
      exercises: [ex('back_squat', { notes: 'Bajar lento' }), ex('leg_press', { supersetId: 's1' }), ex('leg_curl', { supersetId: 's1', restSeconds: null }), ex('plank', { repMin: null, repMax: null })],
    };
    const { code, excluded } = encodeShareCode(routine, () => true);
    expect(excluded).toBe(0);
    expect(code.startsWith(SHARE_PREFIX)).toBe(true);
    const result = decodeShareCode(`Mira mi rutina:\n${code}\n¡Pruébala!`, opts);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.skipped).toBe(0);
    expect(result.draft).toMatchObject({ id: null, name: 'Pierna · fuerza ñ', weekdays: 0, folder: '' });
    const out = result.draft.exercises;
    expect(out.map((e) => e.exerciseId)).toEqual(['back_squat', 'leg_press', 'leg_curl', 'plank']);
    expect(out.map((e) => e.position)).toEqual([0, 1, 2, 3]);
    expect(out[0]).toMatchObject({ notes: 'Bajar lento', repMin: 8, repMax: 12, restSeconds: 120 });
    expect(out[1]!.supersetId).toBe(out[2]!.supersetId);
    expect(out[1]!.supersetId).not.toBe('s1');
    expect(out[2]!.restSeconds).toBeNull();
    expect(out[3]).toMatchObject({ repMin: null, repMax: null });
    expect(out.every((e) => e.id.startsWith('new-'))).toBe(true);
  });

  it('leaves out exercises the other device cannot know (own custom exercises)', () => {
    const { code, excluded } = encodeShareCode({ name: 'R', exercises: [ex('back_squat'), ex('custom-123')] }, (id) => id !== 'custom-123');
    expect(excluded).toBe(1);
    const r = decodeShareCode(code, opts);
    expect(r.ok && r.draft.exercises.map((e) => e.exerciseId)).toEqual(['back_squat']);
  });

  it('reports missing, broken and empty codes', () => {
    expect(decodeShareCode('hola', opts)).toEqual({ ok: false, error: 'notFound' });
    expect(decodeShareCode(`${SHARE_PREFIX}abcde`, opts)).toEqual({ ok: false, error: 'invalid' });
    expect(decodeShareCode(raw('nope'), opts)).toEqual({ ok: false, error: 'invalid' });
    expect(decodeShareCode(SHARE_PREFIX + base64UrlEncode(Uint8Array.from([0xff, 0xfe])), opts)).toEqual({ ok: false, error: 'invalid' });
    expect(decodeShareCode(raw({ n: 'X', e: [{ x: 'unknown', s: 3 }] }), opts)).toEqual({ ok: false, error: 'empty' });
  });

  it('clamps and cleans untrusted values', () => {
    const r = decodeShareCode(
      raw({ n: '  Evil\u0000 name  ' + 'x'.repeat(200), e: [{ x: 'back_squat', s: 99, r: [500, -3], t: 7, g: 1, o: 'a\u0007b' }, { x: 'unknown' }, 'junk', { x: 'leg_press', s: '4' }] }),
      opts,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.skipped).toBe(2);
    expect(r.draft.name.length).toBeLessThanOrEqual(80);
    expect(r.draft.name.startsWith('Evil name')).toBe(true);
    const [first, second] = r.draft.exercises;
    expect(first!.targetSets).toBe(10);
    expect(first!.restSeconds).toBeNull();
    expect(first!.notes).toBe('ab');
    // A lone superset member becomes a plain exercise.
    expect(first!.supersetId).toBeNull();
    expect(second!.targetSets).toBe(3);
  });

  it('uses the fallback name and caps the number of exercises', () => {
    const many = Array.from({ length: SHARE_EXERCISES_MAX + 5 }, () => ({ x: 'plank', s: 2 }));
    const r = decodeShareCode(raw({ e: many }), opts);
    expect(r.ok && r.draft.name).toBe('Rutina');
    expect(r.ok && r.draft.exercises.length).toBe(SHARE_EXERCISES_MAX);
    expect(r.ok && r.skipped).toBe(5);
  });
});
