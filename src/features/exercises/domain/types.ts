export type MuscleGroup =
  | 'chest'
  | 'back'
  | 'lats'
  | 'traps'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'core'
  | 'glutes'
  | 'quads'
  | 'hamstrings'
  | 'calves'
  | 'adductors'
  | 'full_body'
  | 'cardio';

export type Equipment =
  | 'barbell'
  | 'dumbbell'
  | 'machine'
  | 'cable'
  | 'bodyweight'
  | 'kettlebell'
  | 'band'
  | 'smith_machine'
  | 'cardio_machine'
  | 'none';

export type MovementPattern =
  | 'horizontal_push'
  | 'vertical_push'
  | 'horizontal_pull'
  | 'vertical_pull'
  | 'squat'
  | 'hinge'
  | 'lunge'
  | 'isolation'
  | 'carry'
  | 'core'
  | 'cardio';

/** How a set of this exercise is measured. Drives the set input UI and PR rules. */
export type TrackingType = 'weight_reps' | 'bodyweight_reps' | 'duration' | 'distance_duration';

export type Difficulty = 'beginner' | 'intermediate' | 'advanced';

export interface LocalizedText {
  es: string;
  en: string;
}

export interface Exercise {
  /** Stable identifier, also used as the server key. Never rename once shipped. */
  id: string;
  name: LocalizedText;
  primaryMuscles: MuscleGroup[];
  secondaryMuscles: MuscleGroup[];
  equipment: Equipment;
  movement: MovementPattern;
  tracking: TrackingType;
  /** Null for exercises the user created: the app does not grade them. */
  difficulty: Difficulty | null;
  unilateral: boolean;
  /** True for exercises the user created (id starts with `custom_`). */
  custom?: boolean;
  /** A custom exercise the user deleted: still named in history, hidden from the library. */
  archived?: boolean;
}

export const MUSCLE_GROUPS: readonly MuscleGroup[] = [
  'chest', 'back', 'lats', 'traps', 'shoulders', 'biceps', 'triceps', 'forearms', 'core',
  'glutes', 'quads', 'hamstrings', 'calves', 'adductors', 'full_body', 'cardio',
];
export const EQUIPMENT: readonly Equipment[] = [
  'barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'kettlebell', 'band', 'smith_machine', 'cardio_machine', 'none',
];
export const MOVEMENT_PATTERNS: readonly MovementPattern[] = [
  'horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull', 'squat', 'hinge', 'lunge', 'isolation', 'carry', 'core', 'cardio',
];
export const TRACKING_TYPES: readonly TrackingType[] = ['weight_reps', 'bodyweight_reps', 'duration', 'distance_duration'];
