import { SEED_EXERCISES } from '../../data/seedExercises';
import { getExercise, libraryExercises, setCustomExercises } from '../catalog';
import {
  cleanName,
  customExerciseId,
  EMPTY_CUSTOM_FORM,
  formFromRecord,
  isCustomExerciseId,
  toExercise,
  validateCustomExercise,
  type CustomExerciseRecord,
} from '../customExercises';

const UUID = '3F2504E0-4F89-41D3-9A0C-0305E82C3301';
const rec = (over: Partial<CustomExerciseRecord> = {}): CustomExerciseRecord => ({
  id: UUID,
  name: 'Press Hammer inclinado',
  primaryMuscle: 'chest',
  equipment: 'machine',
  movement: 'horizontal_push',
  unilateral: false,
  tracking: 'weight_reps',
  deletedAt: null,
  ...over,
});

describe('custom exercise ids', () => {
  it('derives a server-valid id from the row UUID', () => {
    const id = customExerciseId(UUID);
    expect(id).toBe('custom_3f2504e04f8941d39a0c0305e82c3301');
    expect(id).toMatch(/^[a-z0-9_]{1,64}$/);
    expect(isCustomExerciseId(id)).toBe(true);
    expect(isCustomExerciseId('barbell_bench_press')).toBe(false);
    expect(() => customExerciseId('not-a-uuid')).toThrow();
  });
});

describe('toExercise', () => {
  it('maps a record to a catalog-shaped exercise without inventing a level', () => {
    expect(toExercise(rec({ name: '  Press   Hammer ' }))).toEqual({
      id: 'custom_3f2504e04f8941d39a0c0305e82c3301',
      name: { es: 'Press Hammer', en: 'Press Hammer' },
      primaryMuscles: ['chest'],
      secondaryMuscles: [],
      equipment: 'machine',
      movement: 'horizontal_push',
      tracking: 'weight_reps',
      difficulty: null,
      unilateral: false,
      custom: true,
      archived: false,
    });
    expect(toExercise(rec({ deletedAt: '2026-12-15T10:00:00.000Z' })).archived).toBe(true);
  });
});

describe('validateCustomExercise', () => {
  const full = { ...EMPTY_CUSTOM_FORM, name: ' Remo  Gironda ', primaryMuscle: 'back' as const, equipment: 'cable' as const, movement: 'horizontal_pull' as const };

  it('accepts a complete form and cleans the name', () => {
    expect(validateCustomExercise(full, [])).toEqual({
      ok: true,
      value: { name: 'Remo Gironda', primaryMuscle: 'back', equipment: 'cable', movement: 'horizontal_pull', tracking: 'weight_reps', unilateral: false },
    });
  });

  it('requires every field', () => {
    const res = validateCustomExercise({ name: '   ', primaryMuscle: null, equipment: null, movement: null, tracking: null, unilateral: false }, []);
    expect(res).toEqual({ ok: false, errors: { name: 'required', primaryMuscle: 'required', equipment: 'required', movement: 'required', tracking: 'required' } });
  });

  it('limits the name length', () => {
    expect(validateCustomExercise({ ...full, name: 'a'.repeat(80) }, []).ok).toBe(true);
    expect(validateCustomExercise({ ...full, name: 'a'.repeat(81) }, [])).toEqual({ ok: false, errors: { name: 'tooLong' } });
  });

  it('rejects a duplicate of the user’s own active exercise, ignoring accents, case and the one being edited', () => {
    const existing = [rec({ name: 'Remo gironda' }), rec({ id: '00000000-0000-4000-8000-000000000002', name: 'Remo Viejo', deletedAt: '2026-12-15T10:00:00.000Z' })];
    expect(validateCustomExercise({ ...full, name: 'REMO GIRÓNDA' }, existing)).toEqual({ ok: false, errors: { name: 'duplicate' } });
    expect(validateCustomExercise({ ...full, name: 'Remo Gironda' }, existing, UUID).ok).toBe(true);
    expect(validateCustomExercise({ ...full, name: 'remo viejo' }, existing).ok).toBe(true); // deleted ones free their name
    expect(validateCustomExercise({ ...full, name: 'Press de banca con barra' }, existing).ok).toBe(true); // catalog names may be reused
  });

  it('round-trips a record into the edit form', () => {
    expect(formFromRecord(rec())).toEqual({ name: 'Press Hammer inclinado', primaryMuscle: 'chest', equipment: 'machine', movement: 'horizontal_push', tracking: 'weight_reps', unilateral: false });
    expect(toExercise(rec({ unilateral: true })).unilateral).toBe(true);
  });
});

describe('catalog registry', () => {
  afterEach(() => setCustomExercises([]));

  it('resolves custom exercises (archived too) but lists only active ones', () => {
    const active = toExercise(rec());
    const archived = toExercise(rec({ id: '00000000-0000-4000-8000-000000000009', name: 'Viejo', deletedAt: '2026-12-15T10:00:00.000Z' }));
    setCustomExercises([active, archived]);
    expect(getExercise(active.id)?.name.es).toBe('Press Hammer inclinado');
    expect(getExercise(archived.id)?.archived).toBe(true);
    expect(libraryExercises().length).toBe(SEED_EXERCISES.length + 1);
    expect(libraryExercises().map((e) => e.id)).toContain(active.id);
    expect(getExercise('barbell_bench_press')?.custom).toBeUndefined();
  });

  it('never lets a custom entry shadow a catalog id', () => {
    setCustomExercises([{ ...toExercise(rec()), id: 'barbell_bench_press', name: { es: 'X', en: 'X' } }]);
    expect(getExercise('barbell_bench_press')?.name.es).toBe('Press de banca con barra');
    expect(libraryExercises().length).toBe(SEED_EXERCISES.length);
  });
});

describe('cleanName', () => {
  it('collapses whitespace', () => {
    expect(cleanName('\t a  b\n c ')).toBe('a b c');
  });
});
