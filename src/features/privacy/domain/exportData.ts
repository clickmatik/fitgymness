/**
 * Personal data export (GDPR access + portability). Pure: turns the rows and
 * stored preferences gathered by the state layer into one self-describing,
 * machine-readable JSON document. No React, no I/O.
 *
 * Units are explicit in field names (kg, g, kcal, seconds, meters) and never
 * converted to the user's display unit, so the file stays unambiguous.
 */

import { customExerciseId } from '@/features/exercises/domain/customExercises';
import { clockFromMinutes, sleepDurationMinutes } from '@/features/onboarding/domain/dailyRoutine';
import { latestPerDate } from '@/features/body/domain/body';
import { latestPerNight } from '@/features/sleep/domain/sleep';
import { normalizeWeekdays, weekdaysOf } from '@/features/routines/domain/weekdays';

export const EXPORT_FORMAT = 'fitgymness-export';
export const EXPORT_VERSION = 1;

// Raw on-device rows (snake_case, as stored in SQLite). Deleted rows are excluded by the reader.
export interface SessionRow {
  id: string;
  name: string;
  status: string;
  started_at: string;
  ended_at: string | null;
  notes: string;
  routine_id: string | null;
  created_at: string;
  updated_at: string;
}
export interface WorkoutExerciseRow {
  id: string;
  session_id: string;
  exercise_id: string;
  position: number;
  notes: string;
  superset_id?: string | null;
}
export interface SetRow {
  id: string;
  workout_exercise_id: string;
  position: number;
  set_type: string;
  weight_kg: number | null;
  reps: number | null;
  duration_seconds: number | null;
  distance_meters: number | null;
  rir: number | null;
  rpe: number | null;
  side?: string | null;
  completed: number;
  completed_at: string | null;
}
const EXPORT_WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
export type ExportWeekday = (typeof EXPORT_WEEKDAYS)[number];

export interface RoutineRow {
  id: string;
  name: string;
  notes: string;
  /** Planned weekdays bitmask (bit 0 = Monday); older rows may lack it. */
  weekdays?: number;
  /** Folder name ('' = none); older rows may lack it. */
  folder?: string;
  created_at: string;
  updated_at: string;
}
export interface RoutineExerciseRow {
  id: string;
  routine_id: string;
  exercise_id: string;
  position: number;
  target_sets: number;
  rep_min: number | null;
  rep_max: number | null;
  rest_seconds: number | null;
  notes: string;
  superset_id?: string | null;
}
export interface DiaryRow {
  id: string;
  entry_date: string;
  meal: string;
  name: string;
  amount_g: number | null;
  kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  source: string;
  external_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface FavoriteRow {
  id: string;
  exercise_id: string;
  created_at: string;
}

export interface CustomExerciseRow {
  id: string;
  name: string;
  primary_muscle: string;
  equipment: string;
  movement: string;
  tracking: string;
  unilateral?: number | null;
  created_at: string;
  updated_at: string;
}

export interface WaterRow {
  id: string;
  log_date: string;
  amount_ml: number;
  created_at: string;
  updated_at: string;
}

export interface HabitRow {
  id: string;
  name: string;
  icon: string;
  weekdays: number;
  paused: number;
  position: number;
  created_at: string;
  updated_at: string;
}

export interface HabitLogRow {
  habit_id: string;
  log_date: string;
}

export interface SleepRow {
  id: string;
  night_date: string;
  bed_minutes: number;
  wake_minutes: number;
  quality: number | null;
  created_at: string;
  updated_at: string;
}

export interface JournalRow {
  id: string;
  entry_date: string;
  mood: number | null;
  energy: number | null;
  stress: number | null;
  note: string | null;
  created_at: string;
  updated_at: string;
}

export interface PhotoRow {
  id: string;
  taken_on: string;
  pose: string;
  note: string | null;
  created_at: string;
}

export interface SavedMealRow {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
}

export interface SavedMealItemRow {
  saved_meal_id: string;
  position: number;
  name: string;
  amount_g: number | null;
  kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  source: string;
  external_id: string | null;
}

export interface CustomFoodRow {
  id: string;
  name: string;
  brand: string | null;
  kcal_100g: number | null;
  protein_100g: number | null;
  carbs_100g: number | null;
  fat_100g: number | null;
  serving_g: number | null;
  created_at: string;
  updated_at: string;
}

export interface RecipeRow {
  id: string;
  name: string;
  servings: number;
  created_at: string;
  updated_at: string;
}

export interface RecipeIngredientRow {
  recipe_id: string;
  position: number;
  name: string;
  amount_g: number;
  kcal_100g: number | null;
  protein_100g: number | null;
  carbs_100g: number | null;
  fat_100g: number | null;
  source: string;
  external_id: string | null;
}

export interface ShoppingRow {
  id: string;
  name: string;
  amount: number | null;
  unit: string | null;
  category: string;
  checked: number;
  created_at: string;
  updated_at: string;
}

export interface MealPlanRow {
  id: string;
  plan_date: string;
  meal: string;
  recipe_id: string | null;
  title: string;
  servings: number;
  created_at: string;
  updated_at: string;
}

export interface PantryRow {
  id: string;
  name: string;
  amount: number | null;
  unit: string | null;
  location: string;
  expires_on: string | null;
  created_at: string;
  updated_at: string;
}

export interface BodyRow {
  id: string;
  log_date: string;
  weight_kg: number | null;
  waist_cm: number | null;
  hip_cm: number | null;
  chest_cm: number | null;
  arm_cm: number | null;
  thigh_cm: number | null;
  created_at: string;
  updated_at: string;
}

export interface ExportRows {
  sessions: SessionRow[];
  workoutExercises: WorkoutExerciseRow[];
  sets: SetRow[];
  routines: RoutineRow[];
  routineExercises: RoutineExerciseRow[];
  diary: DiaryRow[];
  favorites: FavoriteRow[];
  customExercises: CustomExerciseRow[];
  /** Optional so older callers keep working; missing = none. */
  waterLogs?: WaterRow[];
  habits?: HabitRow[];
  habitLogs?: HabitLogRow[];
  sleepLogs?: SleepRow[];
  savedMeals?: SavedMealRow[];
  savedMealItems?: SavedMealItemRow[];
  customFoods?: CustomFoodRow[];
  bodyLogs?: BodyRow[];
  recipes?: RecipeRow[];
  recipeIngredients?: RecipeIngredientRow[];
  shoppingItems?: ShoppingRow[];
  mealPlanItems?: MealPlanRow[];
  pantryItems?: PantryRow[];
  journalEntries?: JournalRow[];
  progressPhotos?: PhotoRow[];
}

/** A consent decision as stored on the server (audit trail: every change is a new row). */
export interface ConsentRow {
  consent_type: string;
  granted: boolean;
  document_version: string;
  created_at: string;
}

/** One AI coach message as recorded on the server for quotas (no text is ever stored there). */
export interface AiUsageRow {
  feature: string;
  status: string;
  simulated: boolean;
  model: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  created_at: string;
}

/** The caller's social data on the server (Friends). Reports are not readable by clients. */
export interface SocialRecordsInput {
  profile: { handle: string; display_name: string; share_activity: boolean; created_at: string } | null;
  connections: { handle: string; display_name: string; state: string; since: string }[];
  blocked: { handle: string; display_name: string; blocked_at: string }[];
  posts: { kind: string; payload: unknown; occurred_at: string; created_at: string }[];
  supportsGiven: { event_id: string; created_at: string }[];
  /** Friendly Rivalry teases sent and received (numbers as the server compared them). */
  rivalries?: { direction: string; handle: string; exercise_id: string; sender_weight_kg: number; sender_reps: number; recipient_weight_kg: number; recipient_reps: number; phrase_id: string; created_at: string }[];
  rivalryOptIn?: boolean;
  rivalryMuted?: { handle: string }[];
  /** Friends push preferences (null = never changed, defaults apply) and devices registered for push. */
  notifications?: { friend_requests: boolean; supports: boolean; rivalry: boolean } | null;
  pushDevices?: { platform: string; created_at: string }[];
}

/** Records that only exist on the server for a signed-in user. */
export type ServerRecordsInput =
  | { status: 'notSignedIn' }
  | { status: 'unavailable' }
  | {
      status: 'included';
      accountCreatedAt: string | null;
      consents: ConsentRow[];
      aiUsage?: AiUsageRow[];
      /** null = the social part could not be read (export again online); omitted = not attempted. */
      social?: SocialRecordsInput | null;
    };

export type ExportedSocial =
  | { status: 'unavailable' }
  | {
      status: 'included';
      profile: { handle: string; displayName: string; shareActivity: boolean; createdAt: string } | null;
      /** Friends and pending requests, by username (the other person's account id is not exported). */
      connections: { handle: string; displayName: string; state: string; since: string }[];
      blocked: { handle: string; displayName: string; blockedAt: string }[];
      posts: { kind: string; content: unknown; occurredAt: string; postedAt: string }[];
      supportsGiven: { postId: string; givenAt: string }[];
      rivalryOptIn: boolean;
      rivalries: { direction: string; handle: string; exerciseId: string; sender: { weightKg: number; reps: number }; recipient: { weightKg: number; reps: number }; phraseId: string; at: string }[];
      rivalryMuted: string[];
      /** Friends push preferences; null = defaults (all on). */
      notifications: { friendRequests: boolean; supports: boolean; rivalry: boolean } | null;
      /** Phones registered for Friends push (the push token itself is not exported). */
      pushDevices: { platform: string; registeredAt: string }[];
      /** Reports you sent are kept for moderation and are not readable from the app. */
      note: string;
    };

export type ExportedServerRecords =
  | { status: 'notSignedIn' | 'unavailable' }
  | {
      status: 'included';
      accountCreatedAt: string | null;
      consents: { type: string; granted: boolean; documentVersion: string; recordedAt: string }[];
      /** AI coach usage ledger: one entry per message sent (the conversation itself is in `coach`). */
      aiUsage: { feature: string; status: string; simulated: boolean; model: string | null; inputTokens: number | null; outputTokens: number | null; recordedAt: string }[];
      /** Friends data; omitted when the export did not try to read it. */
      social?: ExportedSocial;
    };

export interface ExportInput {
  exportedAt: string;
  appVersion: string | null;
  /** Human-readable explanation, in the user's language. */
  about: string;
  account: { userId: string; email: string | null } | null;
  /** Already reduced to plain data (no functions, no sync bookkeeping). */
  profile: Record<string, unknown>;
  settings: Record<string, unknown>;
  nutritionGoals: Record<string, unknown>;
  rows: ExportRows;
  /** Server-only records (consent history, account creation); omitted = not attempted. */
  serverRecords?: ServerRecordsInput;
  /** AI coach data kept on this device (conversation, consent date); omitted = none. */
  coach?: Record<string, unknown>;
  /** Catalog name for an exercise id in the user's language, or null if unknown. */
  exerciseName: (exerciseId: string) => string | null;
}

export interface ExportedSet {
  position: number;
  type: string;
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
  distanceMeters: number | null;
  rir: number | null;
  rpe: number | null;
  /** 'left' | 'right'; null = both sides / not recorded. */
  side: string | null;
  completed: boolean;
  completedAt: string | null;
}

export interface FitgymnessExport {
  format: typeof EXPORT_FORMAT;
  version: typeof EXPORT_VERSION;
  exportedAt: string;
  appVersion: string | null;
  about: string;
  account: { userId: string; email: string | null } | null;
  /**
   * Server-only records: "included", "notSignedIn" (nothing on the server), or
   * "unavailable" (signed in but the server could not be reached: export again online).
   */
  serverRecords: ExportedServerRecords;
  /** AI coach conversation and settings stored only on this device. */
  coach: Record<string, unknown>;
  profile: Record<string, unknown>;
  settings: Record<string, unknown>;
  nutritionGoals: Record<string, unknown>;
  workouts: {
    id: string;
    name: string;
    status: string;
    startedAt: string;
    endedAt: string | null;
    notes: string;
    routineId: string | null;
    createdAt: string;
    updatedAt: string;
    exercises: { id: string; exerciseId: string; exerciseName: string | null; position: number; notes: string; supersetId: string | null; sets: ExportedSet[] }[];
  }[];
  routines: {
    id: string;
    name: string;
    notes: string;
    /** Weekdays the routine is planned for, Monday first (empty = not planned). */
    plannedWeekdays: ExportWeekday[];
    /** Folder name; '' = no folder. */
    folder: string;
    createdAt: string;
    updatedAt: string;
    exercises: {
      id: string;
      exerciseId: string;
      exerciseName: string | null;
      position: number;
      targetSets: number;
      repMin: number | null;
      repMax: number | null;
      restSeconds: number | null;
      notes: string;
      supersetId: string | null;
    }[];
  }[];
  nutritionDiary: {
    id: string;
    date: string;
    meal: string;
    name: string;
    amountG: number | null;
    kcal: number | null;
    proteinG: number | null;
    carbsG: number | null;
    fatG: number | null;
    source: string;
    /** Barcode of the Open Food Facts product the values came from (data © Open Food Facts contributors, ODbL). */
    openFoodFactsCode: string | null;
    /** Anses-Ciqual food code the values came from ("Anses. 2025. Ciqual French food composition table"). */
    ciqualCode: string | null;
    createdAt: string;
    updatedAt: string;
  }[];
  /** One entry per exercise, even if two devices each saved it. */
  favoriteExercises: { exerciseId: string; exerciseName: string | null; addedAt: string }[];
  /** Exercises the user created; exerciseId is how workouts and routines refer to them. */
  customExercises: {
    exerciseId: string;
    name: string;
    primaryMuscle: string;
    equipment: string;
    movement: string;
    tracking: string;
    unilateral: boolean;
    createdAt: string;
    updatedAt: string;
  }[];
  /** Every drink logged (ml), by day. The daily goal is in profile.preferences.waterGoalMl. */
  waterLog: { id: string; date: string; amountMl: number; createdAt: string; updatedAt: string }[];
  /** Custom habits with the days they were done (local dates, once each). */
  habits: { id: string; name: string; icon: string; plannedWeekdays: ExportWeekday[]; paused: boolean; createdAt: string; updatedAt: string; doneDates: string[] }[];
  /** One entry per night (date you woke up, local). Times as typed, minutes after midnight; quality 1–5 or null. */
  sleepLog: { id: string; date: string; bedtime: string; wakeTime: string; durationMinutes: number; quality: number | null; createdAt: string; updatedAt: string }[];
  /** Private journal (this device only): mood / energy / stress 1–5 (null = not entered) and the note. */
  journal: { id: string; date: string; mood: number | null; energy: number | null; stress: number | null; note: string | null; createdAt: string; updatedAt: string }[];
  /** Progress photos on this device: dates, pose and note only. The images stay in the app (not in this file). */
  progressPhotos: { id: string; date: string; pose: string; note: string | null; createdAt: string }[];
  /** Saved meals and their foods (copies, with the source of their values). Null values were not entered. */
  savedMeals: {
    id: string;
    name: string;
    createdAt: string;
    updatedAt: string;
    foods: { name: string; amountG: number | null; kcal: number | null; proteinG: number | null; carbsG: number | null; fatG: number | null; source: string; externalId: string | null }[];
  }[];
  /** "Mis alimentos": values per 100 g as you entered them (null = not entered); usual serving in grams. */
  customFoods: {
    id: string;
    name: string;
    brand: string | null;
    per100g: { kcal: number | null; proteinG: number | null; carbsG: number | null; fatG: number | null };
    servingG: number | null;
    createdAt: string;
    updatedAt: string;
  }[];
  /** "Mis recetas": servings the recipe makes and its ingredients (grams, values per 100 g; null = not entered). */
  recipes: {
    id: string;
    name: string;
    servings: number;
    createdAt: string;
    updatedAt: string;
    ingredients: { name: string; amountG: number; per100g: { kcal: number | null; proteinG: number | null; carbsG: number | null; fatG: number | null }; source: string; externalId: string | null }[];
  }[];
  /** Shopping list: quantity in grams, millilitres or pieces ("unit"); null = no quantity. */
  shoppingList: { id: string; name: string; amount: number | null; unit: string | null; category: string; bought: boolean; createdAt: string; updatedAt: string }[];
  /** Weekly meal plan by local date: a recipe (recipeId) or free text, with servings. */
  mealPlan: { id: string; date: string; meal: string; recipeId: string | null; title: string; servings: number; createdAt: string; updatedAt: string }[];
  /** Pantry: quantity in grams, millilitres or pieces ("unit"); place; the date the user typed (YYYY-MM-DD) or null. */
  pantry: { id: string; name: string; amount: number | null; unit: string | null; location: string; expiresOn: string | null; createdAt: string; updatedAt: string }[];
  /** Optional bodyweight (kg) and circumferences (cm), one entry per local date; null = not measured. */
  bodyLog: {
    id: string;
    date: string;
    weightKg: number | null;
    waistCm: number | null;
    hipCm: number | null;
    chestCm: number | null;
    armCm: number | null;
    thighCm: number | null;
    createdAt: string;
    updatedAt: string;
  }[];
}

function groupBy<T>(items: readonly T[], key: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = map.get(k);
    if (list) list.push(item);
    else map.set(k, [item]);
  }
  return map;
}

const byPosition = (a: { position: number; id: string }, b: { position: number; id: string }) => a.position - b.position || a.id.localeCompare(b.id);
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Builds the export document. Children are nested under their parent; a child
 * whose parent is not in the input (e.g. parent deleted) is left out.
 * Order: workouts by start time, routines by creation, diary by date then creation.
 */
export function buildExport(input: ExportInput): FitgymnessExport {
  const { rows } = input;
  const setsByExercise = groupBy(rows.sets, (s) => s.workout_exercise_id);
  const exercisesBySession = groupBy(rows.workoutExercises, (e) => e.session_id);
  const exercisesByRoutine = groupBy(rows.routineExercises, (e) => e.routine_id);

  const workouts = [...rows.sessions]
    .sort((a, b) => byText(a.started_at, b.started_at) || byText(a.id, b.id))
    .map((s) => ({
      id: s.id,
      name: s.name,
      status: s.status,
      startedAt: s.started_at,
      endedAt: s.ended_at,
      notes: s.notes,
      routineId: s.routine_id,
      createdAt: s.created_at,
      updatedAt: s.updated_at,
      exercises: [...(exercisesBySession.get(s.id) ?? [])].sort(byPosition).map((e) => ({
        id: e.id,
        exerciseId: e.exercise_id,
        exerciseName: input.exerciseName(e.exercise_id),
        position: e.position,
        notes: e.notes,
        supersetId: e.superset_id ?? null,
        sets: [...(setsByExercise.get(e.id) ?? [])].sort(byPosition).map(
          (set): ExportedSet => ({
            position: set.position,
            type: set.set_type,
            weightKg: set.weight_kg,
            reps: set.reps,
            durationSeconds: set.duration_seconds,
            distanceMeters: set.distance_meters,
            rir: set.rir,
            rpe: set.rpe,
            side: set.side ?? null,
            completed: set.completed === 1,
            completedAt: set.completed_at,
          }),
        ),
      })),
    }));

  const routines = [...rows.routines]
    .sort((a, b) => byText(a.created_at, b.created_at) || byText(a.id, b.id))
    .map((r) => ({
      id: r.id,
      name: r.name,
      notes: r.notes,
      plannedWeekdays: weekdaysOf(normalizeWeekdays(r.weekdays)).map((i) => EXPORT_WEEKDAYS[i] as ExportWeekday),
      folder: r.folder ?? '',
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      exercises: [...(exercisesByRoutine.get(r.id) ?? [])].sort(byPosition).map((e) => ({
        id: e.id,
        exerciseId: e.exercise_id,
        exerciseName: input.exerciseName(e.exercise_id),
        position: e.position,
        targetSets: e.target_sets,
        repMin: e.rep_min,
        repMax: e.rep_max,
        restSeconds: e.rest_seconds,
        notes: e.notes,
        supersetId: e.superset_id ?? null,
      })),
    }));

  const nutritionDiary = [...rows.diary]
    .sort((a, b) => byText(a.entry_date, b.entry_date) || byText(a.created_at, b.created_at) || byText(a.id, b.id))
    .map((d) => ({
      id: d.id,
      date: d.entry_date,
      meal: d.meal,
      name: d.name,
      amountG: d.amount_g,
      kcal: d.kcal,
      proteinG: d.protein_g,
      carbsG: d.carbs_g,
      fatG: d.fat_g,
      source: d.source,
      openFoodFactsCode: d.source === 'open_food_facts' ? d.external_id : null,
      ciqualCode: d.source === 'ciqual' ? d.external_id : null,
      createdAt: d.created_at,
      updatedAt: d.updated_at,
    }));

  const firstFavorite = new Map<string, FavoriteRow>();
  for (const f of rows.favorites) {
    const seen = firstFavorite.get(f.exercise_id);
    if (!seen || byText(f.created_at, seen.created_at) < 0) firstFavorite.set(f.exercise_id, f);
  }
  const favoriteExercises = [...firstFavorite.values()]
    .sort((a, b) => byText(a.created_at, b.created_at) || byText(a.exercise_id, b.exercise_id))
    .map((f) => ({ exerciseId: f.exercise_id, exerciseName: input.exerciseName(f.exercise_id), addedAt: f.created_at }));

  const customExercises = [...rows.customExercises]
    .sort((a, b) => byText(a.created_at, b.created_at) || byText(a.id, b.id))
    .map((c) => ({
      exerciseId: customExerciseId(c.id),
      name: c.name,
      primaryMuscle: c.primary_muscle,
      equipment: c.equipment,
      movement: c.movement,
      tracking: c.tracking,
      unilateral: c.unilateral === 1,
      createdAt: c.created_at,
      updatedAt: c.updated_at,
    }));

  const waterLog = [...(rows.waterLogs ?? [])]
    .sort((a, b) => byText(a.log_date, b.log_date) || byText(a.created_at, b.created_at) || byText(a.id, b.id))
    .map((w) => ({ id: w.id, date: w.log_date, amountMl: w.amount_ml, createdAt: w.created_at, updatedAt: w.updated_at }));

  const doneByHabit = new Map<string, Set<string>>();
  for (const l of rows.habitLogs ?? []) {
    const set = doneByHabit.get(l.habit_id) ?? new Set<string>();
    set.add(l.log_date);
    doneByHabit.set(l.habit_id, set);
  }
  const habits = [...(rows.habits ?? [])]
    .sort((a, b) => a.position - b.position || byText(a.created_at, b.created_at) || byText(a.id, b.id))
    .map((h) => ({
      id: h.id,
      name: h.name,
      icon: h.icon,
      plannedWeekdays: weekdaysOf(normalizeWeekdays(h.weekdays)).map((i) => EXPORT_WEEKDAYS[i] as ExportWeekday),
      paused: h.paused === 1,
      createdAt: h.created_at,
      updatedAt: h.updated_at,
      doneDates: [...(doneByHabit.get(h.id) ?? [])].sort(),
    }));

  const sleepLog = latestPerNight((rows.sleepLogs ?? []).map((r) => ({ ...r, date: r.night_date, updatedAt: r.updated_at })))
    .reverse()
    .map((r) => ({
      id: r.id,
      date: r.night_date,
      bedtime: clockFromMinutes(r.bed_minutes),
      wakeTime: clockFromMinutes(r.wake_minutes),
      durationMinutes: sleepDurationMinutes(r.bed_minutes, r.wake_minutes) ?? 0,
      quality: r.quality,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

  const journal = [...(rows.journalEntries ?? [])]
    .sort((a, b) => byText(a.entry_date, b.entry_date))
    .map((r) => ({ id: r.id, date: r.entry_date, mood: r.mood, energy: r.energy, stress: r.stress, note: r.note, createdAt: r.created_at, updatedAt: r.updated_at }));

  const progressPhotos = [...(rows.progressPhotos ?? [])]
    .sort((a, b) => byText(a.taken_on, b.taken_on) || byText(a.created_at, b.created_at))
    .map((r) => ({ id: r.id, date: r.taken_on, pose: r.pose, note: r.note, createdAt: r.created_at }));

  const itemsByMeal = groupBy(rows.savedMealItems ?? [], (i) => i.saved_meal_id);
  const savedMeals = [...(rows.savedMeals ?? [])]
    .sort((a, b) => byText(a.name, b.name) || byText(a.id, b.id))
    .map((m) => ({
      id: m.id,
      name: m.name,
      createdAt: m.created_at,
      updatedAt: m.updated_at,
      foods: [...(itemsByMeal.get(m.id) ?? [])]
        .sort((a, b) => a.position - b.position)
        .map((i) => ({ name: i.name, amountG: i.amount_g, kcal: i.kcal, proteinG: i.protein_g, carbsG: i.carbs_g, fatG: i.fat_g, source: i.source, externalId: i.external_id })),
    }));

  const customFoods = [...(rows.customFoods ?? [])]
    .sort((a, b) => byText(a.name, b.name) || byText(a.id, b.id))
    .map((f) => ({
      id: f.id,
      name: f.name,
      brand: f.brand,
      per100g: { kcal: f.kcal_100g, proteinG: f.protein_100g, carbsG: f.carbs_100g, fatG: f.fat_100g },
      servingG: f.serving_g,
      createdAt: f.created_at,
      updatedAt: f.updated_at,
    }));

  const ingredientsByRecipe = groupBy(rows.recipeIngredients ?? [], (i) => i.recipe_id);
  const recipes = [...(rows.recipes ?? [])]
    .sort((a, b) => byText(a.name, b.name) || byText(a.id, b.id))
    .map((r) => ({
      id: r.id,
      name: r.name,
      servings: r.servings,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      ingredients: [...(ingredientsByRecipe.get(r.id) ?? [])]
        .sort((a, b) => a.position - b.position)
        .map((i) => ({
          name: i.name,
          amountG: i.amount_g,
          per100g: { kcal: i.kcal_100g, proteinG: i.protein_100g, carbsG: i.carbs_100g, fatG: i.fat_100g },
          source: i.source,
          externalId: i.external_id,
        })),
    }));

  const shoppingList = [...(rows.shoppingItems ?? [])]
    .sort((a, b) => byText(a.name, b.name) || byText(a.id, b.id))
    .map((i) => ({ id: i.id, name: i.name, amount: i.amount, unit: i.unit, category: i.category, bought: i.checked === 1, createdAt: i.created_at, updatedAt: i.updated_at }));

  const mealOrder = ['breakfast', 'lunch', 'dinner', 'snack'];
  const mealPlan = [...(rows.mealPlanItems ?? [])]
    .sort((a, b) => byText(a.plan_date, b.plan_date) || mealOrder.indexOf(a.meal) - mealOrder.indexOf(b.meal) || byText(a.created_at, b.created_at) || byText(a.id, b.id))
    .map((i) => ({ id: i.id, date: i.plan_date, meal: i.meal, recipeId: i.recipe_id, title: i.title, servings: i.servings, createdAt: i.created_at, updatedAt: i.updated_at }));

  const pantry = [...(rows.pantryItems ?? [])]
    .sort((a, b) => byText(a.name, b.name) || byText(a.id, b.id))
    .map((i) => ({ id: i.id, name: i.name, amount: i.amount, unit: i.unit, location: i.location, expiresOn: i.expires_on, createdAt: i.created_at, updatedAt: i.updated_at }));

  const bodyLog = latestPerDate((rows.bodyLogs ?? []).map((r) => ({ ...r, date: r.log_date, updatedAt: r.updated_at })))
    .reverse()
    .map((r) => ({
      id: r.id,
      date: r.log_date,
      weightKg: r.weight_kg,
      waistCm: r.waist_cm,
      hipCm: r.hip_cm,
      chestCm: r.chest_cm,
      armCm: r.arm_cm,
      thighCm: r.thigh_cm,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt: input.exportedAt,
    appVersion: input.appVersion,
    about: input.about,
    account: input.account,
    serverRecords: exportServerRecords(input.serverRecords ?? (input.account ? { status: 'unavailable' } : { status: 'notSignedIn' })),
    coach: input.coach ?? {},
    profile: input.profile,
    settings: input.settings,
    nutritionGoals: input.nutritionGoals,
    workouts,
    routines,
    nutritionDiary,
    favoriteExercises,
    customExercises,
    waterLog,
    habits,
    sleepLog,
    journal,
    progressPhotos,
    savedMeals,
    customFoods,
    recipes,
    shoppingList,
    mealPlan,
    pantry,
    bodyLog,
  };
}

function exportServerRecords(records: ServerRecordsInput): ExportedServerRecords {
  if (records.status !== 'included') return { status: records.status };
  return {
    status: 'included',
    accountCreatedAt: records.accountCreatedAt,
    consents: [...records.consents]
      .sort((a, b) => byText(a.created_at, b.created_at) || byText(a.consent_type, b.consent_type))
      .map((c) => ({ type: c.consent_type, granted: c.granted, documentVersion: c.document_version, recordedAt: c.created_at })),
    aiUsage: [...(records.aiUsage ?? [])]
      .sort((a, b) => byText(a.created_at, b.created_at))
      .map((u) => ({ feature: u.feature, status: u.status, simulated: u.simulated, model: u.model, inputTokens: u.input_tokens, outputTokens: u.output_tokens, recordedAt: u.created_at })),
    ...(records.social !== undefined ? { social: exportSocial(records.social) } : {}),
  };
}

function exportSocial(social: SocialRecordsInput | null): ExportedSocial {
  if (!social) return { status: 'unavailable' };
  const p = social.profile;
  return {
    status: 'included',
    profile: p ? { handle: p.handle, displayName: p.display_name, shareActivity: p.share_activity, createdAt: p.created_at } : null,
    connections: [...social.connections].sort((a, b) => byText(a.handle, b.handle)).map((c) => ({ handle: c.handle, displayName: c.display_name, state: c.state, since: c.since })),
    blocked: [...social.blocked].sort((a, b) => byText(a.blocked_at, b.blocked_at)).map((b) => ({ handle: b.handle, displayName: b.display_name, blockedAt: b.blocked_at })),
    posts: [...social.posts].sort((a, b) => byText(a.occurred_at, b.occurred_at)).map((x) => ({ kind: x.kind, content: x.payload, occurredAt: x.occurred_at, postedAt: x.created_at })),
    supportsGiven: [...social.supportsGiven].sort((a, b) => byText(a.created_at, b.created_at)).map((x) => ({ postId: x.event_id, givenAt: x.created_at })),
    rivalryOptIn: social.rivalryOptIn === true,
    rivalries: [...(social.rivalries ?? [])]
      .sort((a, b) => byText(a.created_at, b.created_at))
      .map((r) => ({
        direction: r.direction,
        handle: r.handle,
        exerciseId: r.exercise_id,
        sender: { weightKg: r.sender_weight_kg, reps: r.sender_reps },
        recipient: { weightKg: r.recipient_weight_kg, reps: r.recipient_reps },
        phraseId: r.phrase_id,
        at: r.created_at,
      })),
    rivalryMuted: (social.rivalryMuted ?? []).map((m) => m.handle).sort(byText),
    notifications: social.notifications ? { friendRequests: social.notifications.friend_requests, supports: social.notifications.supports, rivalry: social.notifications.rivalry } : null,
    pushDevices: [...(social.pushDevices ?? [])].sort((a, b) => byText(a.created_at, b.created_at)).map((d) => ({ platform: d.platform, registeredAt: d.created_at })),
    note: 'Reports you sent are kept for moderation and cannot be read from the app; ask support for them.',
  };
}

export interface ExportSummary {
  workouts: number;
  sets: number;
  routines: number;
  diaryEntries: number;
  waterLogs: number;
  habits: number;
  sleepNights: number;
  journalDays: number;
  savedMeals: number;
  customFoods: number;
  recipes: number;
  shoppingItems: number;
  plannedMeals: number;
  pantryItems: number;
  bodyEntries: number;
  /** Server-only records: included, not signed in, or not reachable. */
  serverRecords: ExportedServerRecords['status'];
}

export function summarizeExport(data: FitgymnessExport): ExportSummary {
  return {
    workouts: data.workouts.length,
    sets: data.workouts.reduce((n, w) => n + w.exercises.reduce((m, e) => m + e.sets.length, 0), 0),
    routines: data.routines.length,
    diaryEntries: data.nutritionDiary.length,
    waterLogs: data.waterLog.length,
    habits: data.habits.length,
    sleepNights: data.sleepLog.length,
    journalDays: data.journal.length,
    savedMeals: data.savedMeals.length,
    customFoods: data.customFoods.length,
    recipes: data.recipes.length,
    shoppingItems: data.shoppingList.length,
    plannedMeals: data.mealPlan.length,
    pantryItems: data.pantry.length,
    bodyEntries: data.bodyLog.length,
    serverRecords: data.serverRecords.status,
  };
}

export function serializeExport(data: FitgymnessExport): string {
  return `${JSON.stringify(data, null, 2)}\n`;
}

/** `fitgymness-export-YYYY-MM-DD.json`, using the device's local date. */
export function exportFileName(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `fitgymness-export-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`;
}

/** Copies only the listed keys whose values are plain data (drops functions and unknown keys). */
export function pickPlainData<T extends object>(source: T, keys: readonly (keyof T & string)[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    const value = source[key];
    if (typeof value !== 'function' && value !== undefined) out[key] = value;
  }
  return out;
}
