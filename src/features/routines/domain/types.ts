export interface RoutineExercise {
  id: string;
  exerciseId: string;
  position: number;
  targetSets: number;
  /** Target rep range; null for time/distance exercises or when not set. */
  repMin: number | null;
  repMax: number | null;
  /** Rest after each set; null = use the user's default. */
  restSeconds: number | null;
  notes: string;
  /** Adjacent exercises with the same id form a superset; null = on its own. */
  supersetId: string | null;
}

/** Planned weekdays as a bitmask: bit 0 = Monday … bit 6 = Sunday. 0 = not planned. */
export type WeekdayMask = number;

export interface Routine {
  id: string;
  name: string;
  notes: string;
  weekdays: WeekdayMask;
  /** Folder name; '' = no folder. */
  folder: string;
  updatedAt: string;
  exercises: RoutineExercise[];
}

export interface RoutineSummary {
  id: string;
  name: string;
  exerciseCount: number;
  setCount: number;
  weekdays: WeekdayMask;
  folder: string;
  updatedAt: string;
}

/** Editable copy used by the routine editor. Exercise ids are kept so edits update rows in place. */
export interface RoutineDraft {
  id: string | null;
  name: string;
  notes: string;
  weekdays: WeekdayMask;
  folder: string;
  exercises: RoutineExercise[];
}
