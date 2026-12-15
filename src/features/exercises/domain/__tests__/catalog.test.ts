import { SEED_EXERCISES } from '../../data/seedExercises';
import { activeFilterCount, alternativesFor, exerciseName, filterExercises, getExercise, normalizeSearch } from '../catalog';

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

  it('filters by difficulty, movement pattern and an id set (favorites)', () => {
    const adv = filterExercises(SEED_EXERCISES, { difficulty: 'advanced' });
    expect(adv.map((e) => e.id)).toEqual(['deadlift']);
    const hinge = filterExercises(SEED_EXERCISES, { movement: 'hinge' }).map((e) => e.id);
    expect(hinge.sort()).toEqual(['deadlift', 'hip_thrust', 'romanian_deadlift']);
    const fav = filterExercises(SEED_EXERCISES, { onlyIds: new Set(['plank', 'push_up', 'not_an_exercise']) }).map((e) => e.id);
    expect(fav.sort()).toEqual(['plank', 'push_up']);
    expect(filterExercises(SEED_EXERCISES, { onlyIds: new Set() })).toEqual([]);
    // Filters combine (AND).
    expect(filterExercises(SEED_EXERCISES, { movement: 'squat', equipment: 'machine' }).map((e) => e.id)).toEqual(['leg_press']);
  });

  it('counts active filters, ignoring the text query', () => {
    expect(activeFilterCount({ query: 'press' })).toBe(0);
    expect(activeFilterCount({ muscle: 'chest', difficulty: null, onlyIds: new Set() })).toBe(2);
    expect(activeFilterCount({ muscle: 'chest', equipment: 'cable', difficulty: 'beginner', movement: 'isolation', onlyIds: null })).toBe(4);
  });

  it('suggests alternatives with the same main muscle and movement, other equipment first', () => {
    const bench = getExercise('barbell_bench_press')!;
    const alts = alternativesFor(bench, SEED_EXERCISES).map((e) => e.id);
    // Same tracking (weight_reps) beats bodyweight push-ups; never includes itself or isolation work.
    expect(alts).toEqual(['incline_dumbbell_press', 'push_up']);
    const row = alternativesFor(getExercise('barbell_row')!, SEED_EXERCISES).map((e) => e.id);
    expect(row).toEqual(['dumbbell_row', 'seated_cable_row']);
    const squat = alternativesFor(getExercise('back_squat')!, SEED_EXERCISES).map((e) => e.id);
    expect(squat).toEqual(['goblet_squat', 'leg_press']);
    expect(alternativesFor(getExercise('back_squat')!, SEED_EXERCISES, 1)).toHaveLength(1);
    expect(alternativesFor(getExercise('standing_calf_raise')!, SEED_EXERCISES)).toEqual([]);
  });
});
