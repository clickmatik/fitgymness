import { SEED_EXERCISES } from '../../data/seedExercises';
import { exerciseName, filterExercises, getExercise, normalizeSearch } from '../catalog';

describe('exercise catalog', () => {
  it('has unique, stable ids', () => {
    const ids = SEED_EXERCISES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    ids.forEach((id) => expect(id).toMatch(/^[a-z0-9_]+$/));
  });

  it('has both languages for every exercise', () => {
    SEED_EXERCISES.forEach((e) => {
      expect(e.name.es.length).toBeGreaterThan(0);
      expect(e.name.en.length).toBeGreaterThan(0);
      expect(e.primaryMuscles.length).toBeGreaterThan(0);
    });
  });

  it('searches accent-insensitively in both languages', () => {
    expect(normalizeSearch('Bíceps ')).toBe('biceps');
    expect(filterExercises(SEED_EXERCISES, { query: 'biceps' }).map((e) => e.id)).toContain('barbell_curl');
    expect(filterExercises(SEED_EXERCISES, { query: 'bench' }).map((e) => e.id)).toContain('barbell_bench_press');
    expect(filterExercises(SEED_EXERCISES, { query: 'press banca' }).map((e) => e.id)).toEqual(['barbell_bench_press']);
  });

  it('filters by muscle (primary or secondary) and equipment', () => {
    const chest = filterExercises(SEED_EXERCISES, { muscle: 'chest' });
    expect(chest.every((e) => e.primaryMuscles.includes('chest') || e.secondaryMuscles.includes('chest'))).toBe(true);
    const cables = filterExercises(SEED_EXERCISES, { equipment: 'cable' });
    expect(cables.length).toBeGreaterThan(0);
    expect(cables.every((e) => e.equipment === 'cable')).toBe(true);
  });

  it('resolves names by language', () => {
    const e = getExercise('pull_up');
    expect(exerciseName(e, 'es')).toBe('Dominadas');
    expect(exerciseName(e, 'en-GB')).toBe('Pull-up');
    expect(exerciseName(undefined, 'es')).toBe('—');
  });
});
