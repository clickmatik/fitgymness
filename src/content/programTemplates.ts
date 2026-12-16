/**
 * TEMPORARY founder-facing content. Program templates written for Fitgymness from generic
 * training structures (full body, upper/lower, push/pull/legs); not copied from any app or
 * book, and NOT reviewed by a qualified coach. The UI says so. The founder should have a
 * professional review sets, reps and rest before launch (FITGYMNESS_MASTER: never present
 * unverified instructions as professionally validated).
 *
 * Exercise ids must exist in the seed library (a unit test checks this).
 */
import type { ProgramTemplate, TemplateExercise } from '@/features/routines/domain/templates';

export const PROGRAM_TEMPLATES_STATUS = 'TEMPORARY' as const;

const lift = (exerciseId: string, sets: number, min: number, max: number, restSeconds: number): TemplateExercise => ({
  exerciseId,
  sets,
  reps: [min, max],
  restSeconds,
});
const timed = (exerciseId: string, sets: number, restSeconds: number): TemplateExercise => ({ exerciseId, sets, reps: null, restSeconds });

export const PROGRAM_TEMPLATES: readonly ProgramTemplate[] = [
  {
    id: 'full_body_3',
    name: { es: 'Cuerpo completo 3 días', en: 'Full body 3 days' },
    description: {
      es: 'Tres sesiones a la semana que trabajan todo el cuerpo. Buena base si empiezas o vuelves a entrenar.',
      en: 'Three weekly sessions that train the whole body. A good base if you are starting or coming back.',
    },
    level: 'beginner',
    days: [
      {
        name: { es: 'Cuerpo completo A', en: 'Full body A' },
        weekday: 0,
        exercises: [lift('goblet_squat', 3, 8, 12, 120), lift('incline_dumbbell_press', 3, 8, 12, 120), lift('lat_pulldown', 3, 8, 12, 90), lift('romanian_deadlift', 3, 8, 12, 120), timed('plank', 3, 60)],
      },
      {
        name: { es: 'Cuerpo completo B', en: 'Full body B' },
        weekday: 2,
        exercises: [lift('leg_press', 3, 10, 12, 120), lift('dumbbell_shoulder_press', 3, 8, 12, 90), lift('seated_cable_row', 3, 10, 12, 90), lift('hip_thrust', 3, 8, 12, 120), lift('hammer_curl', 2, 10, 15, 60)],
      },
      {
        name: { es: 'Cuerpo completo C', en: 'Full body C' },
        weekday: 4,
        exercises: [lift('walking_lunge', 3, 8, 12, 90), lift('push_up', 3, 8, 15, 90), lift('dumbbell_row', 3, 8, 12, 90), lift('leg_curl', 3, 10, 15, 90), lift('lateral_raise', 2, 12, 15, 60)],
      },
    ],
  },
  {
    id: 'upper_lower_4',
    name: { es: 'Torso / pierna 4 días', en: 'Upper / lower 4 days' },
    description: {
      es: 'Cuatro sesiones alternando torso y pierna. Para quien ya entrena con regularidad.',
      en: 'Four sessions alternating upper and lower body. For people who already train regularly.',
    },
    level: 'intermediate',
    days: [
      {
        name: { es: 'Torso A', en: 'Upper A' },
        weekday: 0,
        exercises: [lift('barbell_bench_press', 4, 6, 8, 180), lift('barbell_row', 4, 6, 8, 180), lift('dumbbell_shoulder_press', 3, 8, 10, 120), lift('lat_pulldown', 3, 8, 12, 90), lift('triceps_pushdown', 3, 10, 12, 60)],
      },
      {
        name: { es: 'Pierna A', en: 'Lower A' },
        weekday: 1,
        exercises: [lift('back_squat', 4, 6, 8, 180), lift('romanian_deadlift', 3, 8, 10, 180), lift('leg_extension', 3, 10, 12, 90), lift('standing_calf_raise', 3, 10, 15, 60), timed('plank', 3, 60)],
      },
      {
        name: { es: 'Torso B', en: 'Upper B' },
        weekday: 3,
        exercises: [lift('overhead_press', 4, 6, 8, 180), lift('pull_up', 4, 6, 10, 180), lift('incline_dumbbell_press', 3, 8, 12, 120), lift('seated_cable_row', 3, 10, 12, 90), lift('barbell_curl', 3, 8, 12, 60)],
      },
      {
        name: { es: 'Pierna B', en: 'Lower B' },
        weekday: 4,
        exercises: [lift('deadlift', 3, 4, 6, 180), lift('leg_press', 3, 10, 12, 120), lift('leg_curl', 3, 10, 12, 90), lift('walking_lunge', 2, 10, 12, 90), lift('hanging_knee_raise', 3, 8, 12, 60)],
      },
    ],
  },
  {
    id: 'push_pull_legs_3',
    name: { es: 'Empuje / tirón / pierna', en: 'Push / pull / legs' },
    description: {
      es: 'Tres sesiones separadas por tipo de movimiento: empujes, tirones y pierna.',
      en: 'Three sessions split by movement: pushing, pulling and legs.',
    },
    level: 'intermediate',
    days: [
      {
        name: { es: 'Empuje', en: 'Push' },
        weekday: 0,
        exercises: [lift('barbell_bench_press', 4, 6, 10, 180), lift('overhead_press', 3, 6, 10, 180), lift('incline_dumbbell_press', 3, 8, 12, 120), lift('lateral_raise', 3, 12, 15, 60), lift('triceps_pushdown', 3, 10, 12, 60)],
      },
      {
        name: { es: 'Tirón', en: 'Pull' },
        weekday: 2,
        exercises: [lift('pull_up', 4, 6, 10, 180), lift('barbell_row', 3, 6, 10, 180), lift('seated_cable_row', 3, 10, 12, 90), lift('barbell_curl', 3, 8, 12, 60), lift('hammer_curl', 2, 10, 12, 60)],
      },
      {
        name: { es: 'Pierna', en: 'Legs' },
        weekday: 4,
        exercises: [lift('back_squat', 4, 6, 10, 180), lift('romanian_deadlift', 3, 8, 10, 180), lift('leg_press', 3, 10, 12, 120), lift('leg_curl', 3, 10, 12, 90), lift('standing_calf_raise', 3, 12, 15, 60)],
      },
    ],
  },
  {
    id: 'home_dumbbells_3',
    name: { es: 'En casa con mancuernas', en: 'At home with dumbbells' },
    description: {
      es: 'Tres sesiones de cuerpo completo con mancuernas y tu propio peso.',
      en: 'Three full-body sessions with dumbbells and bodyweight.',
    },
    level: 'beginner',
    days: [
      {
        name: { es: 'Casa A', en: 'Home A' },
        weekday: 0,
        exercises: [lift('goblet_squat', 3, 10, 15, 90), lift('push_up', 3, 8, 15, 90), lift('dumbbell_row', 3, 10, 12, 90), lift('dumbbell_shoulder_press', 3, 8, 12, 90), timed('plank', 3, 60)],
      },
      {
        name: { es: 'Casa B', en: 'Home B' },
        weekday: 2,
        exercises: [lift('walking_lunge', 3, 10, 12, 90), lift('incline_dumbbell_press', 3, 8, 12, 90), lift('hammer_curl', 3, 10, 12, 60), lift('lateral_raise', 3, 12, 15, 60), timed('plank', 3, 60)],
      },
      {
        name: { es: 'Casa C', en: 'Home C' },
        weekday: 4,
        exercises: [lift('goblet_squat', 3, 10, 15, 90), lift('dumbbell_row', 3, 10, 12, 90), lift('push_up', 3, 8, 15, 90), lift('walking_lunge', 2, 10, 12, 90), lift('dumbbell_shoulder_press', 2, 10, 12, 90)],
      },
    ],
  },
];
