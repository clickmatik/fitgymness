/**
 * Exercise catalog the AI coach may use in routine proposals: a copy of the app's seed catalog
 * (src/features/exercises/data/seedExercises.ts), kept here because Edge Functions cannot import app
 * code. A Jest test fails when the two drift apart. Order: id, Spanish name, English name, equipment, tracking.
 */
export type CoachExercise = readonly [id: string, es: string, en: string, equipment: string, tracking: string];

export const COACH_EXERCISES: readonly CoachExercise[] = [
  ['barbell_bench_press', 'Press de banca con barra', 'Barbell Bench Press', 'barbell', 'weight_reps'],
  ['incline_dumbbell_press', 'Press inclinado con mancuernas', 'Incline Dumbbell Press', 'dumbbell', 'weight_reps'],
  ['push_up', 'Flexiones', 'Push-up', 'bodyweight', 'bodyweight_reps'],
  ['cable_fly', 'Aperturas en polea', 'Cable Fly', 'cable', 'weight_reps'],
  ['overhead_press', 'Press militar con barra', 'Barbell Overhead Press', 'barbell', 'weight_reps'],
  ['dumbbell_shoulder_press', 'Press de hombro con mancuernas', 'Dumbbell Shoulder Press', 'dumbbell', 'weight_reps'],
  ['lateral_raise', 'Elevaciones laterales', 'Dumbbell Lateral Raise', 'dumbbell', 'weight_reps'],
  ['pull_up', 'Dominadas', 'Pull-up', 'bodyweight', 'bodyweight_reps'],
  ['lat_pulldown', 'Jalón al pecho', 'Lat Pulldown', 'cable', 'weight_reps'],
  ['barbell_row', 'Remo con barra', 'Barbell Row', 'barbell', 'weight_reps'],
  ['seated_cable_row', 'Remo sentado en polea', 'Seated Cable Row', 'cable', 'weight_reps'],
  ['dumbbell_row', 'Remo con mancuerna a una mano', 'One-Arm Dumbbell Row', 'dumbbell', 'weight_reps'],
  ['barbell_curl', 'Curl de bíceps con barra', 'Barbell Curl', 'barbell', 'weight_reps'],
  ['hammer_curl', 'Curl martillo', 'Hammer Curl', 'dumbbell', 'weight_reps'],
  ['triceps_pushdown', 'Extensión de tríceps en polea', 'Triceps Pushdown', 'cable', 'weight_reps'],
  ['back_squat', 'Sentadilla trasera con barra', 'Barbell Back Squat', 'barbell', 'weight_reps'],
  ['goblet_squat', 'Sentadilla goblet', 'Goblet Squat', 'dumbbell', 'weight_reps'],
  ['leg_press', 'Prensa de piernas', 'Leg Press', 'machine', 'weight_reps'],
  ['romanian_deadlift', 'Peso muerto rumano', 'Romanian Deadlift', 'barbell', 'weight_reps'],
  ['deadlift', 'Peso muerto convencional', 'Conventional Deadlift', 'barbell', 'weight_reps'],
  ['hip_thrust', 'Hip thrust con barra', 'Barbell Hip Thrust', 'barbell', 'weight_reps'],
  ['walking_lunge', 'Zancadas caminando', 'Walking Lunge', 'dumbbell', 'weight_reps'],
  ['leg_curl', 'Curl femoral en máquina', 'Machine Leg Curl', 'machine', 'weight_reps'],
  ['leg_extension', 'Extensión de cuádriceps', 'Leg Extension', 'machine', 'weight_reps'],
  ['standing_calf_raise', 'Elevación de talones de pie', 'Standing Calf Raise', 'machine', 'weight_reps'],
  ['plank', 'Plancha', 'Plank', 'bodyweight', 'duration'],
  ['hanging_knee_raise', 'Elevación de rodillas colgado', 'Hanging Knee Raise', 'bodyweight', 'bodyweight_reps'],
  ['treadmill_run', 'Carrera en cinta', 'Treadmill Run', 'cardio_machine', 'distance_duration'],
  ['stationary_bike', 'Bicicleta estática', 'Stationary Bike', 'cardio_machine', 'distance_duration'],
  ['rowing_machine', 'Remo ergómetro', 'Rowing Machine', 'cardio_machine', 'distance_duration'],
];

export const COACH_EXERCISE_IDS: ReadonlySet<string> = new Set(COACH_EXERCISES.map((e) => e[0]));
