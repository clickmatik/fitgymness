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

describe('filter by available equipment', () => {
  it('keeps exercises doable with the declared equipment plus bodyweight', () => {
    const available = new Set(['dumbbell', 'bodyweight', 'none'] as const);
    const result = filterExercises(SEED_EXERCISES, { availableEquipment: available });
    expect(result.length).toBeGreaterThan(0);
    expect(result.every((e) => available.has(e.equipment as 'dumbbell'))).toBe(true);
    expect(result.some((e) => e.equipment === 'bodyweight')).toBe(true);
    expect(result.some((e) => e.equipment === 'barbell')).toBe(false);
    expect(activeFilterCount({ availableEquipment: available })).toBe(1);
    expect(filterExercises(SEED_EXERCISES, { availableEquipment: null })).toHaveLength(SEED_EXERCISES.length);
  });
});


describe('avoided exercises', () => {
  it('can hide excluded ids and counts as a filter', () => {
    const result = filterExercises(SEED_EXERCISES, { excludeIds: new Set(['back_squat']) });
    expect(result).toHaveLength(SEED_EXERCISES.length - 1);
    expect(result.some((e) => e.id === 'back_squat')).toBe(false);
    expect(activeFilterCount({ excludeIds: new Set(['back_squat']) })).toBe(1);
  });
  it('ranks avoided alternatives last instead of dropping them', () => {
    const squat = getExercise('back_squat')!;
    expect(alternativesFor(squat, SEED_EXERCISES, 5, new Set(['goblet_squat'])).map((e) => e.id)).toEqual(['leg_press', 'goblet_squat']);
    expect(alternativesFor(squat, SEED_EXERCISES, 1, new Set(['goblet_squat'])).map((e) => e.id)).toEqual(['leg_press']);
  });
});

describe('onlyCustom filter ("Tuyos")', () => {
  it('keeps only the user exercises and counts as an active filter', () => {
    const mine = { ...SEED_EXERCISES[0]!, id: 'custom_1', custom: true };
    const list = [...SEED_EXERCISES, mine];
    expect(filterExercises(list, { onlyCustom: true }).map((e) => e.id)).toEqual(['custom_1']);
    expect(filterExercises(list, { onlyCustom: false })).toHaveLength(list.length);
    expect(activeFilterCount({ onlyCustom: true })).toBe(1);
    expect(activeFilterCount({ onlyCustom: false })).toBe(0);
  });
});
