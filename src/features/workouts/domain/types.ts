export type SetType = 'warmup' | 'working' | 'drop' | 'failure';
export type SessionStatus = 'active' | 'completed' | 'discarded';

export interface WorkoutSet {
  id: string;
  workoutExerciseId: string;
  position: number;
  setType: SetType;
  /** Canonical kilograms. Null when not applicable/entered. */
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
  distanceMeters: number | null;
  rir: number | null;
  rpe: number | null;
  /** Side for unilateral work; null = both sides / not recorded. */
  side: SetSide | null;
  completed: boolean;
  completedAt: string | null;
}

export type SetSide = 'left' | 'right';

export interface WorkoutExercise {
  id: string;
  sessionId: string;
  exerciseId: string;
  position: number;
  notes: string;
  /** Adjacent exercises with the same id form a superset; null = on its own. */
  supersetId: string | null;
  sets: WorkoutSet[];
}

export interface WorkoutSession {
  id: string;
  name: string;
  status: SessionStatus;
  startedAt: string;
  endedAt: string | null;
  notes: string;
  /** Routine this session was started from, if any. */
  routineId: string | null;
  exercises: WorkoutExercise[];
}

/** Flattened historical set used for PR detection and "previous" values. */
export interface HistoricalSet {
  sessionId: string;
  exerciseId: string;
  setType: SetType;
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
  completedAt: string | null;
}
