import type { Db } from '@/db/types';

import type { PhotoRow, JournalRow, BodyRow, CustomFoodRow, RecipeIngredientRow, RecipeRow, ShoppingRow, MealPlanRow, PantryRow, SavedMealItemRow, SavedMealRow, CustomExerciseRow, DiaryRow, HabitLogRow, HabitRow, SleepRow, WaterRow, ExportRows, FavoriteRow, RoutineExerciseRow, RoutineRow, SessionRow, SetRow, WorkoutExerciseRow } from '../domain/exportData';

/** Reads every non-deleted personal record stored on this device, for the data export. */
export class ExportRepository {
  constructor(private readonly db: Db) {}

  async readAll(): Promise<ExportRows> {
    const db = this.db;
    const [sessions, workoutExercises, sets, routines, routineExercises, diary, favorites, customExercises, waterLogs, habits, habitLogs, sleepLogs, savedMeals, savedMealItems, customFoods, bodyLogs, recipes, recipeIngredients, shoppingItems, mealPlanItems, pantryItems, journalEntries, progressPhotos] = await Promise.all([
      db.getAllAsync<SessionRow>(
        `SELECT id, name, status, started_at, ended_at, notes, routine_id, created_at, updated_at
           FROM workout_sessions WHERE deleted_at IS NULL`,
        [],
      ),
      db.getAllAsync<WorkoutExerciseRow>(
        `SELECT id, session_id, exercise_id, position, notes, superset_id FROM workout_exercises WHERE deleted_at IS NULL`,
        [],
      ),
      db.getAllAsync<SetRow>(
        `SELECT id, workout_exercise_id, position, set_type, weight_kg, reps, duration_seconds, distance_meters,
                rir, rpe, side, completed, completed_at
           FROM workout_sets WHERE deleted_at IS NULL`,
        [],
      ),
      db.getAllAsync<RoutineRow>(`SELECT id, name, notes, weekdays, folder, created_at, updated_at FROM routines WHERE deleted_at IS NULL`, []),
      db.getAllAsync<RoutineExerciseRow>(
        `SELECT id, routine_id, exercise_id, position, target_sets, rep_min, rep_max, rest_seconds, notes, superset_id
           FROM routine_exercises WHERE deleted_at IS NULL`,
        [],
      ),
      db.getAllAsync<DiaryRow>(
        `SELECT id, entry_date, meal, name, amount_g, kcal, protein_g, carbs_g, fat_g, source, external_id, created_at, updated_at
           FROM diary_entries WHERE deleted_at IS NULL`,
        [],
      ),
      db.getAllAsync<FavoriteRow>(`SELECT id, exercise_id, created_at FROM exercise_favorites WHERE deleted_at IS NULL`, []),
      db.getAllAsync<CustomExerciseRow>(
        `SELECT id, name, primary_muscle, equipment, movement, tracking, unilateral, created_at, updated_at FROM custom_exercises WHERE deleted_at IS NULL`,
        [],
      ),
      db.getAllAsync<WaterRow>(`SELECT id, log_date, amount_ml, created_at, updated_at FROM water_logs WHERE deleted_at IS NULL`, []),
      db.getAllAsync<HabitRow>(`SELECT id, name, icon, weekdays, paused, position, created_at, updated_at FROM habits WHERE deleted_at IS NULL`, []),
      db.getAllAsync<HabitLogRow>(`SELECT habit_id, log_date FROM habit_logs WHERE deleted_at IS NULL`, []),
      db.getAllAsync<SleepRow>(`SELECT id, night_date, bed_minutes, wake_minutes, quality, created_at, updated_at FROM sleep_logs WHERE deleted_at IS NULL`, []),
      db.getAllAsync<SavedMealRow>(`SELECT id, name, created_at, updated_at FROM saved_meals WHERE deleted_at IS NULL`, []),
      db.getAllAsync<SavedMealItemRow>(
        `SELECT saved_meal_id, position, name, amount_g, kcal, protein_g, carbs_g, fat_g, source, external_id FROM saved_meal_items WHERE deleted_at IS NULL`,
        [],
      ),
      db.getAllAsync<CustomFoodRow>(
        `SELECT id, name, brand, kcal_100g, protein_100g, carbs_100g, fat_100g, serving_g, created_at, updated_at FROM custom_foods WHERE deleted_at IS NULL`,
        [],
      ),
      db.getAllAsync<BodyRow>(
        `SELECT id, log_date, weight_kg, waist_cm, hip_cm, chest_cm, arm_cm, thigh_cm, created_at, updated_at FROM body_logs WHERE deleted_at IS NULL`,
        [],
      ),
      db.getAllAsync<RecipeRow>(`SELECT id, name, servings, created_at, updated_at FROM recipes WHERE deleted_at IS NULL`, []),
      db.getAllAsync<RecipeIngredientRow>(
        `SELECT recipe_id, position, name, amount_g, kcal_100g, protein_100g, carbs_100g, fat_100g, source, external_id FROM recipe_ingredients WHERE deleted_at IS NULL`,
        [],
      ),
      db.getAllAsync<ShoppingRow>(`SELECT id, name, amount, unit, category, checked, created_at, updated_at FROM shopping_items WHERE deleted_at IS NULL`, []),
      db.getAllAsync<MealPlanRow>(`SELECT id, plan_date, meal, recipe_id, title, servings, created_at, updated_at FROM meal_plan_items WHERE deleted_at IS NULL`, []),
      db.getAllAsync<PantryRow>(`SELECT id, name, amount, unit, location, expires_on, created_at, updated_at FROM pantry_items WHERE deleted_at IS NULL`, []),
      db.getAllAsync<JournalRow>(`SELECT id, entry_date, mood, energy, stress, note, created_at, updated_at FROM journal_entries`, []),
      db.getAllAsync<PhotoRow>(`SELECT id, taken_on, pose, note, created_at FROM progress_photos`, []),
    ]);
    return { sessions, workoutExercises, sets, routines, routineExercises, diary, favorites, customExercises, waterLogs, habits, habitLogs, sleepLogs, savedMeals, savedMealItems, customFoods, bodyLogs, recipes, recipeIngredients, shoppingItems, mealPlanItems, pantryItems, journalEntries, progressPhotos };
  }
}
