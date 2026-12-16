import { normalizeAllergens, normalizeDiet } from '@/features/nutrition/domain/dietary';
import { normalizeWaterGoal } from '@/features/hydration/domain/hydration';
import { EXPERIENCE_LEVELS, FITNESS_GOALS, normalizeDailyRoutine, normalizeEquipment, normalizeExerciseIds, TRAINING_LOCATIONS, type TrainingPreferences } from '@/features/onboarding/domain/profile';

/**
 * Decides whether the server copy of the profile should replace the local one.
 * Profile + training preferences are one unit stamped with the same `updated_at`.
 */
export function shouldApplyRemoteProfile(input: {
  remoteUpdatedAt: string | null;
  /** Local unsynced edit time, if any. */
  localDirtyAt: string | null;
  /** Server `updated_at` this device last applied or uploaded. */
  lastRemoteAt: string | null;
}): boolean {
  const remote = input.remoteUpdatedAt ? Date.parse(input.remoteUpdatedAt) : NaN;
  if (Number.isNaN(remote)) return false;
  if (input.lastRemoteAt && remote <= Date.parse(input.lastRemoteAt)) return false;
  if (input.localDirtyAt && Date.parse(input.localDirtyAt) >= remote) return false;
  return true;
}

export interface RemoteProfileRow {
  display_name: string | null;
  birth_date: string | null;
  weight_unit: string | null;
  wellbeing_mode: boolean | null;
  onboarding_completed_at: string | null;
  updated_at: string;
}

export interface RemotePreferencesRow {
  goals: string[] | null;
  experience: string | null;
  weekly_days: number | null;
  session_minutes: number | null;
  location: string | null;
  equipment?: string[] | null;
  avoided_exercises?: string[] | null;
  diet?: string | null;
  allergens?: string[] | null;
  household_size?: number | null;
  cooking_minutes?: number | null;
  food_budget?: string | null;
  meals_per_day?: number | null;
  training_time?: string | null;
  bedtime_minutes?: number | null;
  wake_minutes?: number | null;
  water_goal_ml?: number | string | null;
  limitations: string | null;
}

const pick = <T extends string>(allowed: readonly T[], v: string | null | undefined): T | null =>
  v != null && (allowed as readonly string[]).includes(v) ? (v as T) : null;

/** Server preferences row → local shape, dropping anything outside the allowed values. */
export function preferencesFromRemote(row: RemotePreferencesRow): TrainingPreferences {
  return {
    goals: (row.goals ?? []).map((g) => pick(FITNESS_GOALS, g)).filter((g): g is TrainingPreferences['goals'][number] => g != null),
    experience: pick(EXPERIENCE_LEVELS, row.experience),
    weeklyDays: row.weekly_days != null && row.weekly_days >= 1 && row.weekly_days <= 7 ? row.weekly_days : null,
    sessionMinutes: row.session_minutes != null && row.session_minutes >= 10 && row.session_minutes <= 240 ? row.session_minutes : null,
    location: pick(TRAINING_LOCATIONS, row.location),
    equipment: normalizeEquipment(row.equipment),
    avoidedExercises: normalizeExerciseIds(row.avoided_exercises),
    limitations: (row.limitations ?? '').slice(0, 1000),
    diet: normalizeDiet(row.diet),
    allergens: normalizeAllergens(row.allergens),
    ...normalizeDailyRoutine({
      householdSize: row.household_size,
      cookingMinutes: row.cooking_minutes,
      foodBudget: row.food_budget,
      mealsPerDay: row.meals_per_day,
      trainingTime: row.training_time,
      bedtimeMinutes: row.bedtime_minutes,
      wakeMinutes: row.wake_minutes,
    }),
    waterGoalMl: normalizeWaterGoal(row.water_goal_ml),
  };
}
