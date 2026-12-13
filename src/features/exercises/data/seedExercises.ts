import type { Exercise } from '../domain/types';

/**
 * Starter exercise catalog (DEVELOPMENT SEED).
 *
 * Contains only names, muscle targets, equipment and classification — widely
 * known, non-proprietary facts. Technique instructions, media, common mistakes
 * and safety notes are intentionally NOT included until they are written or
 * licensed and professionally reviewed (FITGYMNESS_MASTER §5.3).
 *
 * IDs are permanent: never rename an id once a build has shipped.
 */
export const SEED_EXERCISES: Exercise[] = [
  ex('barbell_bench_press', 'Press de banca con barra', 'Barbell Bench Press', ['chest'], ['triceps', 'shoulders'], 'barbell', 'horizontal_push', 'weight_reps', 'intermediate'),
  ex('incline_dumbbell_press', 'Press inclinado con mancuernas', 'Incline Dumbbell Press', ['chest'], ['shoulders', 'triceps'], 'dumbbell', 'horizontal_push', 'weight_reps', 'beginner'),
  ex('push_up', 'Flexiones', 'Push-up', ['chest'], ['triceps', 'shoulders', 'core'], 'bodyweight', 'horizontal_push', 'bodyweight_reps', 'beginner'),
  ex('cable_fly', 'Aperturas en polea', 'Cable Fly', ['chest'], ['shoulders'], 'cable', 'isolation', 'weight_reps', 'beginner'),
  ex('overhead_press', 'Press militar con barra', 'Barbell Overhead Press', ['shoulders'], ['triceps', 'core'], 'barbell', 'vertical_push', 'weight_reps', 'intermediate'),
  ex('dumbbell_shoulder_press', 'Press de hombro con mancuernas', 'Dumbbell Shoulder Press', ['shoulders'], ['triceps'], 'dumbbell', 'vertical_push', 'weight_reps', 'beginner'),
  ex('lateral_raise', 'Elevaciones laterales', 'Dumbbell Lateral Raise', ['shoulders'], [], 'dumbbell', 'isolation', 'weight_reps', 'beginner'),
  ex('pull_up', 'Dominadas', 'Pull-up', ['lats'], ['biceps', 'back'], 'bodyweight', 'vertical_pull', 'bodyweight_reps', 'intermediate'),
  ex('lat_pulldown', 'Jalón al pecho', 'Lat Pulldown', ['lats'], ['biceps', 'back'], 'cable', 'vertical_pull', 'weight_reps', 'beginner'),
  ex('barbell_row', 'Remo con barra', 'Barbell Row', ['back'], ['lats', 'biceps'], 'barbell', 'horizontal_pull', 'weight_reps', 'intermediate'),
  ex('seated_cable_row', 'Remo sentado en polea', 'Seated Cable Row', ['back'], ['lats', 'biceps'], 'cable', 'horizontal_pull', 'weight_reps', 'beginner'),
  ex('dumbbell_row', 'Remo con mancuerna a una mano', 'One-Arm Dumbbell Row', ['back'], ['lats', 'biceps'], 'dumbbell', 'horizontal_pull', 'weight_reps', 'beginner', true),
  ex('barbell_curl', 'Curl de bíceps con barra', 'Barbell Curl', ['biceps'], ['forearms'], 'barbell', 'isolation', 'weight_reps', 'beginner'),
  ex('hammer_curl', 'Curl martillo', 'Hammer Curl', ['biceps'], ['forearms'], 'dumbbell', 'isolation', 'weight_reps', 'beginner'),
  ex('triceps_pushdown', 'Extensión de tríceps en polea', 'Triceps Pushdown', ['triceps'], [], 'cable', 'isolation', 'weight_reps', 'beginner'),
  ex('back_squat', 'Sentadilla trasera con barra', 'Barbell Back Squat', ['quads'], ['glutes', 'adductors', 'core'], 'barbell', 'squat', 'weight_reps', 'intermediate'),
  ex('goblet_squat', 'Sentadilla goblet', 'Goblet Squat', ['quads'], ['glutes', 'core'], 'dumbbell', 'squat', 'weight_reps', 'beginner'),
  ex('leg_press', 'Prensa de piernas', 'Leg Press', ['quads'], ['glutes'], 'machine', 'squat', 'weight_reps', 'beginner'),
  ex('romanian_deadlift', 'Peso muerto rumano', 'Romanian Deadlift', ['hamstrings'], ['glutes', 'back'], 'barbell', 'hinge', 'weight_reps', 'intermediate'),
  ex('deadlift', 'Peso muerto convencional', 'Conventional Deadlift', ['hamstrings', 'glutes'], ['back', 'quads', 'forearms'], 'barbell', 'hinge', 'weight_reps', 'advanced'),
  ex('hip_thrust', 'Hip thrust con barra', 'Barbell Hip Thrust', ['glutes'], ['hamstrings'], 'barbell', 'hinge', 'weight_reps', 'beginner'),
  ex('walking_lunge', 'Zancadas caminando', 'Walking Lunge', ['quads', 'glutes'], ['hamstrings'], 'dumbbell', 'lunge', 'weight_reps', 'beginner', true),
  ex('leg_curl', 'Curl femoral en máquina', 'Machine Leg Curl', ['hamstrings'], [], 'machine', 'isolation', 'weight_reps', 'beginner'),
  ex('leg_extension', 'Extensión de cuádriceps', 'Leg Extension', ['quads'], [], 'machine', 'isolation', 'weight_reps', 'beginner'),
  ex('standing_calf_raise', 'Elevación de talones de pie', 'Standing Calf Raise', ['calves'], [], 'machine', 'isolation', 'weight_reps', 'beginner'),
  ex('plank', 'Plancha', 'Plank', ['core'], ['shoulders'], 'bodyweight', 'core', 'duration', 'beginner'),
  ex('hanging_knee_raise', 'Elevación de rodillas colgado', 'Hanging Knee Raise', ['core'], ['forearms'], 'bodyweight', 'core', 'bodyweight_reps', 'intermediate'),
  ex('treadmill_run', 'Carrera en cinta', 'Treadmill Run', ['cardio'], ['quads', 'calves'], 'cardio_machine', 'cardio', 'distance_duration', 'beginner'),
  ex('stationary_bike', 'Bicicleta estática', 'Stationary Bike', ['cardio'], ['quads'], 'cardio_machine', 'cardio', 'distance_duration', 'beginner'),
  ex('rowing_machine', 'Remo ergómetro', 'Rowing Machine', ['cardio'], ['back', 'quads'], 'cardio_machine', 'cardio', 'distance_duration', 'beginner'),
];

function ex(
  id: string,
  es: string,
  en: string,
  primaryMuscles: Exercise['primaryMuscles'],
  secondaryMuscles: Exercise['secondaryMuscles'],
  equipment: Exercise['equipment'],
  movement: Exercise['movement'],
  tracking: Exercise['tracking'],
  difficulty: Exercise['difficulty'],
  unilateral = false,
): Exercise {
  return { id, name: { es, en }, primaryMuscles, secondaryMuscles, equipment, movement, tracking, difficulty, unilateral };
}
