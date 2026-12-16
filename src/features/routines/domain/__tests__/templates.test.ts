import { PROGRAM_TEMPLATES } from '@/content/programTemplates';
import { getExercise } from '@/features/exercises/domain/catalog';
import { SEED_EXERCISES } from '@/features/exercises/data/seedExercises';

import { REST_OPTIONS } from '../routine';
import { fitsEquipment, instantiateTemplate, templateEquipment, uniqueFolderName, type InstantiateOptions } from '../templates';

let n = 0;
const base: InstantiateOptions = {
  language: 'es',
  lookup: getExercise,
  library: SEED_EXERCISES,
  avoided: new Set(),
  available: null,
  planWeekdays: true,
  existingFolders: [],
  newId: () => `id-${++n}`,
};
const byId = (id: string) => PROGRAM_TEMPLATES.find((t) => t.id === id)!;

describe('program templates content', () => {
  it('uses only exercises from the library, unique ids, sane prescriptions', () => {
    expect(new Set(PROGRAM_TEMPLATES.map((t) => t.id)).size).toBe(PROGRAM_TEMPLATES.length);
    for (const t of PROGRAM_TEMPLATES) {
      const weekdays = t.days.map((d) => d.weekday);
      expect(new Set(weekdays).size).toBe(weekdays.length);
      for (const day of t.days)
        for (const ex of day.exercises) {
          const exercise = getExercise(ex.exerciseId);
          expect(exercise).toBeDefined();
          expect(ex.sets).toBeGreaterThanOrEqual(1);
          expect(ex.sets).toBeLessThanOrEqual(10);
          // The editor offers only these rest values.
          expect(ex.restSeconds == null || (REST_OPTIONS as readonly number[]).includes(ex.restSeconds)).toBe(true);
          // Rep ranges only for rep-based work.
          expect(ex.reps == null).toBe(exercise!.tracking === 'duration' || exercise!.tracking === 'distance_duration');
        }
    }
  });
});

describe('instantiateTemplate', () => {
  it('creates one routine per day in a folder named after the program, with planned weekdays', () => {
    const r = instantiateTemplate(byId('full_body_3'), base);
    expect(r.folder).toBe('Cuerpo completo 3 días');
    expect(r.drafts.map((d) => d.name)).toEqual(['Cuerpo completo A', 'Cuerpo completo B', 'Cuerpo completo C']);
    expect(r.drafts.map((d) => d.weekdays)).toEqual([1, 4, 16]);
    expect(r.drafts.every((d) => d.id === null && d.folder === r.folder)).toBe(true);
    const first = r.drafts[0]!.exercises[0]!;
    expect(first).toMatchObject({ exerciseId: 'goblet_squat', position: 0, targetSets: 3, repMin: 8, repMax: 12, restSeconds: 120, supersetId: null });
    expect(r.drafts[0]!.exercises.find((e) => e.exerciseId === 'plank')).toMatchObject({ repMin: null, repMax: null });
    expect(r.substitutions).toEqual([]);
  });
  it('can leave weekdays unplanned and uses English names', () => {
    const r = instantiateTemplate(byId('upper_lower_4'), { ...base, language: 'en', planWeekdays: false });
    expect(r.folder).toBe('Upper / lower 4 days');
    expect(r.drafts.every((d) => d.weekdays === 0)).toBe(true);
  });
  it('swaps avoided exercises for an alternative, preferring the user equipment', () => {
    const r = instantiateTemplate(byId('upper_lower_4'), { ...base, avoided: new Set(['back_squat']), available: new Set(['dumbbell', 'bodyweight', 'none']) });
    const lowerA = r.drafts.find((d) => d.name === 'Pierna A')!;
    expect(lowerA.exercises[0]!.exerciseId).toBe('goblet_squat');
    expect(r.substitutions).toEqual([{ from: 'back_squat', to: 'goblet_squat' }]);
  });
  it('keeps an avoided exercise when nothing comparable exists', () => {
    const r = instantiateTemplate(byId('full_body_3'), { ...base, avoided: new Set(['plank']) });
    expect(r.drafts[0]!.exercises.some((e) => e.exerciseId === 'plank')).toBe(true);
    expect(r.substitutions).toEqual([]);
  });
  it('drops unknown exercises and does not reuse a taken folder name', () => {
    const t = { ...byId('full_body_3'), days: [{ name: { es: 'X', en: 'X' }, weekday: 0, exercises: [{ exerciseId: 'nope', sets: 3, reps: [8, 12] as [number, number], restSeconds: 60 }] }] };
    expect(instantiateTemplate(t, base).drafts).toEqual([]);
    expect(instantiateTemplate(byId('full_body_3'), { ...base, existingFolders: ['cuerpo completo 3 dias'] }).folder).toBe('Cuerpo completo 3 días (2)');
  });
});

describe('equipment helpers', () => {
  it('lists the equipment a template needs and checks it against the user', () => {
    const home = templateEquipment(byId('home_dumbbells_3'), getExercise);
    expect(home).toEqual(['dumbbell']);
    expect(fitsEquipment(home, new Set(['dumbbell', 'bodyweight', 'none']))).toBe(true);
    expect(fitsEquipment(templateEquipment(byId('push_pull_legs_3'), getExercise), new Set(['dumbbell']))).toBe(false);
    expect(fitsEquipment(home, null)).toBeNull();
  });
  it('makes unique folder names', () => {
    expect(uniqueFolderName('Pierna', [])).toBe('Pierna');
    expect(uniqueFolderName('Pierna', ['PIERNA', 'Pierna (2)'])).toBe('Pierna (3)');
  });
});
