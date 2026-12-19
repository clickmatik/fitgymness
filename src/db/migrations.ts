import type { Db } from './types';

/**
 * Ordered, append-only local schema migrations. NEVER edit a migration that has
 * shipped in a build: add a new one. The version is tracked with PRAGMA user_version.
 *
 * Sync-ready conventions: client UUID primary keys, ISO-8601 UTC timestamps,
 * `updated_at` on every mutable row, `deleted_at` soft deletes, and
 * `sync_status` ('pending' | 'synced') for the future Supabase outbox.
 */
export const MIGRATIONS: readonly string[] = [
  // 1 — workout logging core
  `
  CREATE TABLE IF NOT EXISTS workout_sessions (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('active','completed','discarded')),
    started_at TEXT NOT NULL,
    ended_at TEXT,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'pending'
  );
  CREATE INDEX IF NOT EXISTS idx_sessions_status_started ON workout_sessions (status, started_at);

  CREATE TABLE IF NOT EXISTS workout_exercises (
    id TEXT PRIMARY KEY NOT NULL,
    session_id TEXT NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE,
    exercise_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'pending'
  );
  CREATE INDEX IF NOT EXISTS idx_wex_session ON workout_exercises (session_id, position);
  CREATE INDEX IF NOT EXISTS idx_wex_exercise ON workout_exercises (exercise_id);

  CREATE TABLE IF NOT EXISTS workout_sets (
    id TEXT PRIMARY KEY NOT NULL,
    workout_exercise_id TEXT NOT NULL REFERENCES workout_exercises(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    set_type TEXT NOT NULL CHECK (set_type IN ('warmup','working','drop','failure')),
    weight_kg REAL CHECK (weight_kg IS NULL OR weight_kg >= 0),
    reps INTEGER CHECK (reps IS NULL OR reps >= 0),
    duration_seconds INTEGER CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
    distance_meters REAL CHECK (distance_meters IS NULL OR distance_meters >= 0),
    rir REAL,
    rpe REAL CHECK (rpe IS NULL OR (rpe >= 1 AND rpe <= 10)),
    completed INTEGER NOT NULL DEFAULT 0,
    completed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'pending'
  );
  CREATE INDEX IF NOT EXISTS idx_sets_wex ON workout_sets (workout_exercise_id, position);
  `,
  // 2 — sync bookkeeping (which account owns this device's data, last push)
  `
  CREATE TABLE IF NOT EXISTS sync_meta (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_sessions_sync ON workout_sessions (sync_status, updated_at);
  CREATE INDEX IF NOT EXISTS idx_wex_sync ON workout_exercises (sync_status, updated_at);
  CREATE INDEX IF NOT EXISTS idx_sets_sync ON workout_sets (sync_status, updated_at);
  `,
  // 3 — routines (workout templates); sessions remember the routine they came from
  `
  CREATE TABLE IF NOT EXISTS routines (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'pending'
  );
  CREATE INDEX IF NOT EXISTS idx_routines_sync ON routines (sync_status, updated_at);

  CREATE TABLE IF NOT EXISTS routine_exercises (
    id TEXT PRIMARY KEY NOT NULL,
    routine_id TEXT NOT NULL REFERENCES routines(id) ON DELETE CASCADE,
    exercise_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    target_sets INTEGER NOT NULL CHECK (target_sets BETWEEN 1 AND 10),
    rep_min INTEGER CHECK (rep_min IS NULL OR rep_min BETWEEN 1 AND 100),
    rep_max INTEGER CHECK (rep_max IS NULL OR rep_max BETWEEN 1 AND 100),
    rest_seconds INTEGER CHECK (rest_seconds IS NULL OR rest_seconds BETWEEN 15 AND 600),
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'pending'
  );
  CREATE INDEX IF NOT EXISTS idx_rex_routine ON routine_exercises (routine_id, position);
  CREATE INDEX IF NOT EXISTS idx_rex_sync ON routine_exercises (sync_status, updated_at);

  ALTER TABLE workout_sessions ADD COLUMN routine_id TEXT;
  `,
  // 4 — nutrition diary (manual entries; nutrients NULL = not entered, never 0)
  `
  CREATE TABLE IF NOT EXISTS diary_entries (
    id TEXT PRIMARY KEY NOT NULL,
    entry_date TEXT NOT NULL CHECK (entry_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    meal TEXT NOT NULL CHECK (meal IN ('breakfast','lunch','dinner','snack')),
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
    amount_g REAL CHECK (amount_g IS NULL OR (amount_g > 0 AND amount_g <= 5000)),
    kcal REAL CHECK (kcal IS NULL OR (kcal >= 0 AND kcal <= 10000)),
    protein_g REAL CHECK (protein_g IS NULL OR (protein_g >= 0 AND protein_g <= 1000)),
    carbs_g REAL CHECK (carbs_g IS NULL OR (carbs_g >= 0 AND carbs_g <= 1000)),
    fat_g REAL CHECK (fat_g IS NULL OR (fat_g >= 0 AND fat_g <= 1000)),
    source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'pending'
  );
  CREATE INDEX IF NOT EXISTS idx_diary_date ON diary_entries (entry_date, created_at);
  CREATE INDEX IF NOT EXISTS idx_diary_sync ON diary_entries (sync_status, updated_at);
  `,
  // 5 — diary entries can come from Open Food Facts (barcode kept for attribution).
  // SQLite can't change a CHECK constraint in place: rebuild the table, keeping every row.
  `
  CREATE TABLE diary_entries_v5 (
    id TEXT PRIMARY KEY NOT NULL,
    entry_date TEXT NOT NULL CHECK (entry_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    meal TEXT NOT NULL CHECK (meal IN ('breakfast','lunch','dinner','snack')),
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
    amount_g REAL CHECK (amount_g IS NULL OR (amount_g > 0 AND amount_g <= 5000)),
    kcal REAL CHECK (kcal IS NULL OR (kcal >= 0 AND kcal <= 10000)),
    protein_g REAL CHECK (protein_g IS NULL OR (protein_g >= 0 AND protein_g <= 1000)),
    carbs_g REAL CHECK (carbs_g IS NULL OR (carbs_g >= 0 AND carbs_g <= 1000)),
    fat_g REAL CHECK (fat_g IS NULL OR (fat_g >= 0 AND fat_g <= 1000)),
    source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','open_food_facts')),
    external_id TEXT CHECK (
      (source = 'manual' AND external_id IS NULL) OR
      (source = 'open_food_facts' AND external_id IS NOT NULL AND length(external_id) BETWEEN 4 AND 24 AND external_id NOT GLOB '*[^0-9]*')
    ),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'pending'
  );
  INSERT INTO diary_entries_v5 (id, entry_date, meal, name, amount_g, kcal, protein_g, carbs_g, fat_g, source, external_id, created_at, updated_at, deleted_at, sync_status)
    SELECT id, entry_date, meal, name, amount_g, kcal, protein_g, carbs_g, fat_g, source, NULL, created_at, updated_at, deleted_at, sync_status FROM diary_entries;
  DROP TABLE diary_entries;
  ALTER TABLE diary_entries_v5 RENAME TO diary_entries;
  CREATE INDEX IF NOT EXISTS idx_diary_date ON diary_entries (entry_date, created_at);
  CREATE INDEX IF NOT EXISTS idx_diary_sync ON diary_entries (sync_status, updated_at);
  `,
  // 6: diary entries can come from the Anses-Ciqual table (external_id = Ciqual food code).
  // SQLite cannot alter a CHECK constraint, so the table is rebuilt; every row is kept.
  `
  CREATE TABLE diary_entries_v6 (
    id TEXT PRIMARY KEY NOT NULL,
    entry_date TEXT NOT NULL CHECK (entry_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    meal TEXT NOT NULL CHECK (meal IN ('breakfast','lunch','dinner','snack')),
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
    amount_g REAL CHECK (amount_g IS NULL OR (amount_g > 0 AND amount_g <= 5000)),
    kcal REAL CHECK (kcal IS NULL OR (kcal >= 0 AND kcal <= 10000)),
    protein_g REAL CHECK (protein_g IS NULL OR (protein_g >= 0 AND protein_g <= 1000)),
    carbs_g REAL CHECK (carbs_g IS NULL OR (carbs_g >= 0 AND carbs_g <= 1000)),
    fat_g REAL CHECK (fat_g IS NULL OR (fat_g >= 0 AND fat_g <= 1000)),
    source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','open_food_facts','ciqual')),
    external_id TEXT CHECK (
      (source = 'manual' AND external_id IS NULL) OR
      (source = 'open_food_facts' AND external_id IS NOT NULL AND length(external_id) BETWEEN 4 AND 24 AND external_id NOT GLOB '*[^0-9]*') OR
      (source = 'ciqual' AND external_id IS NOT NULL AND length(external_id) BETWEEN 1 AND 6 AND external_id NOT GLOB '*[^0-9]*')
    ),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'pending'
  );
  INSERT INTO diary_entries_v6 (id, entry_date, meal, name, amount_g, kcal, protein_g, carbs_g, fat_g, source, external_id, created_at, updated_at, deleted_at, sync_status)
    SELECT id, entry_date, meal, name, amount_g, kcal, protein_g, carbs_g, fat_g, source, external_id, created_at, updated_at, deleted_at, sync_status FROM diary_entries;
  DROP TABLE diary_entries;
  ALTER TABLE diary_entries_v6 RENAME TO diary_entries;
  CREATE INDEX IF NOT EXISTS idx_diary_date ON diary_entries (entry_date, created_at);
  CREATE INDEX IF NOT EXISTS idx_diary_sync ON diary_entries (sync_status, updated_at);
  `,
  // 7: favorite exercises. One live row per exercise is the goal, but two devices may each
  // create one offline, so readers dedupe by exercise_id and un-favoriting soft-deletes them all.
  `
  CREATE TABLE IF NOT EXISTS exercise_favorites (
    id TEXT PRIMARY KEY NOT NULL,
    exercise_id TEXT NOT NULL CHECK (length(exercise_id) BETWEEN 1 AND 64 AND exercise_id NOT GLOB '*[^a-z0-9_]*'),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'pending'
  );
  CREATE INDEX IF NOT EXISTS idx_exercise_favorites_exercise ON exercise_favorites (exercise_id);
  CREATE INDEX IF NOT EXISTS idx_exercise_favorites_sync ON exercise_favorites (sync_status, updated_at);
  `,
  // 8: exercises the user creates. Their exercise id in workouts/routines is 'custom_' + this
  // row's UUID without dashes. Deleting one is a soft delete so history keeps its name.
  `
  CREATE TABLE IF NOT EXISTS custom_exercises (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
    primary_muscle TEXT NOT NULL CHECK (primary_muscle IN ('chest','back','lats','traps','shoulders','biceps','triceps','forearms','core','glutes','quads','hamstrings','calves','adductors','full_body','cardio')),
    equipment TEXT NOT NULL CHECK (equipment IN ('barbell','dumbbell','machine','cable','bodyweight','kettlebell','band','smith_machine','cardio_machine','none')),
    movement TEXT NOT NULL CHECK (movement IN ('horizontal_push','vertical_push','horizontal_pull','vertical_pull','squat','hinge','lunge','isolation','carry','core','cardio')),
    tracking TEXT NOT NULL CHECK (tracking IN ('weight_reps','bodyweight_reps','duration','distance_duration')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'pending'
  );
  CREATE INDEX IF NOT EXISTS idx_custom_exercises_sync ON custom_exercises (sync_status, updated_at);
  `,
  // 9 — supersets: adjacent exercises sharing a superset_id are done back to back
  `
  ALTER TABLE workout_exercises ADD COLUMN superset_id TEXT;
  ALTER TABLE routine_exercises ADD COLUMN superset_id TEXT;
  `,
  // 10 — unilateral work: a set may record the side it was done with; custom exercises can be unilateral
  `
  ALTER TABLE workout_sets ADD COLUMN side TEXT CHECK (side IS NULL OR side IN ('left','right'));
  ALTER TABLE custom_exercises ADD COLUMN unilateral INTEGER NOT NULL DEFAULT 0 CHECK (unilateral IN (0,1));
  `,
  // 11 — weekly plan: bitmask of the weekdays a routine is planned for (bit 0 = Monday … bit 6 = Sunday)
  `
  ALTER TABLE routines ADD COLUMN weekdays INTEGER NOT NULL DEFAULT 0 CHECK (weekdays BETWEEN 0 AND 127);
  `,
  // 12 — routine folders: a routine may belong to a named folder ('' = no folder)
  `
  ALTER TABLE routines ADD COLUMN folder TEXT NOT NULL DEFAULT '' CHECK (length(folder) <= 40);
  `,
  // 13 — water intake: one row per drink on a local calendar day (log_date = YYYY-MM-DD)
  `
  CREATE TABLE IF NOT EXISTS water_logs (
    id TEXT PRIMARY KEY NOT NULL,
    log_date TEXT NOT NULL CHECK (log_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    amount_ml INTEGER NOT NULL CHECK (amount_ml BETWEEN 1 AND 3000),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'pending'
  );
  CREATE INDEX IF NOT EXISTS idx_water_logs_date ON water_logs (log_date, created_at);
  CREATE INDEX IF NOT EXISTS idx_water_logs_sync ON water_logs (sync_status, updated_at);
  `,
  // 14 — custom habits and the days they were done. One live log per habit and day is the goal,
  // but two offline devices may each create one, so readers dedupe and un-checking removes them all.
  `
  CREATE TABLE IF NOT EXISTS habits (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
    icon TEXT NOT NULL CHECK (length(icon) BETWEEN 1 AND 40),
    weekdays INTEGER NOT NULL CHECK (weekdays BETWEEN 1 AND 127),
    paused INTEGER NOT NULL DEFAULT 0 CHECK (paused IN (0,1)),
    position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'pending'
  );
  CREATE INDEX IF NOT EXISTS idx_habits_sync ON habits (sync_status, updated_at);

  CREATE TABLE IF NOT EXISTS habit_logs (
    id TEXT PRIMARY KEY NOT NULL,
    habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
    log_date TEXT NOT NULL CHECK (log_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'pending'
  );
  CREATE INDEX IF NOT EXISTS idx_habit_logs_day ON habit_logs (log_date, habit_id);
  CREATE INDEX IF NOT EXISTS idx_habit_logs_sync ON habit_logs (sync_status, updated_at);
  `,
  // 15 — sleep log: one night per wake-up date (two offline devices may both log one; readers keep
  // the latest). Times are minutes after midnight on the local clock.
  `
  CREATE TABLE IF NOT EXISTS sleep_logs (
    id TEXT PRIMARY KEY NOT NULL,
    night_date TEXT NOT NULL CHECK (night_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    bed_minutes INTEGER NOT NULL CHECK (bed_minutes BETWEEN 0 AND 1439),
    wake_minutes INTEGER NOT NULL CHECK (wake_minutes BETWEEN 0 AND 1439),
    quality INTEGER CHECK (quality IS NULL OR quality BETWEEN 1 AND 5),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'pending'
  );
  CREATE INDEX IF NOT EXISTS idx_sleep_logs_night ON sleep_logs (night_date);
  CREATE INDEX IF NOT EXISTS idx_sleep_logs_sync ON sleep_logs (sync_status, updated_at);
  `,
  // 16 — saved meals: a named group of foods (copied from diary entries) to log again in one go.
  // Items are copies, so later diary edits never change a saved meal.
  `
  CREATE TABLE IF NOT EXISTS saved_meals (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'pending'
  );
  CREATE INDEX IF NOT EXISTS idx_saved_meals_sync ON saved_meals (sync_status, updated_at);

  CREATE TABLE IF NOT EXISTS saved_meal_items (
    id TEXT PRIMARY KEY NOT NULL,
    saved_meal_id TEXT NOT NULL REFERENCES saved_meals(id) ON DELETE CASCADE,
    position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
    amount_g REAL CHECK (amount_g IS NULL OR (amount_g > 0 AND amount_g <= 5000)),
    kcal REAL CHECK (kcal IS NULL OR (kcal >= 0 AND kcal <= 10000)),
    protein_g REAL CHECK (protein_g IS NULL OR (protein_g >= 0 AND protein_g <= 1000)),
    carbs_g REAL CHECK (carbs_g IS NULL OR (carbs_g >= 0 AND carbs_g <= 1000)),
    fat_g REAL CHECK (fat_g IS NULL OR (fat_g >= 0 AND fat_g <= 1000)),
    source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','open_food_facts','ciqual')),
    external_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'pending'
  );
  CREATE INDEX IF NOT EXISTS idx_saved_meal_items_meal ON saved_meal_items (saved_meal_id, position);
  CREATE INDEX IF NOT EXISTS idx_saved_meal_items_sync ON saved_meal_items (sync_status, updated_at);
  `,
  // 17 — custom foods: the user's own foods with values per 100 g, to log again by grams.
  `
  CREATE TABLE IF NOT EXISTS custom_foods (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
    brand TEXT CHECK (brand IS NULL OR length(brand) BETWEEN 1 AND 60),
    kcal_100g REAL CHECK (kcal_100g IS NULL OR (kcal_100g >= 0 AND kcal_100g <= 900)),
    protein_100g REAL CHECK (protein_100g IS NULL OR (protein_100g >= 0 AND protein_100g <= 100)),
    carbs_100g REAL CHECK (carbs_100g IS NULL OR (carbs_100g >= 0 AND carbs_100g <= 100)),
    fat_100g REAL CHECK (fat_100g IS NULL OR (fat_100g >= 0 AND fat_100g <= 100)),
    serving_g REAL CHECK (serving_g IS NULL OR (serving_g > 0 AND serving_g <= 2000)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'pending'
  );
  CREATE INDEX IF NOT EXISTS idx_custom_foods_sync ON custom_foods (sync_status, updated_at);
  `,
  // 18 — body log: optional bodyweight (kg) and circumferences (cm), one entry per local date.
  `
  CREATE TABLE IF NOT EXISTS body_logs (
    id TEXT PRIMARY KEY NOT NULL,
    log_date TEXT NOT NULL CHECK (log_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    weight_kg REAL CHECK (weight_kg IS NULL OR (weight_kg >= 20 AND weight_kg <= 400)),
    waist_cm REAL CHECK (waist_cm IS NULL OR (waist_cm >= 10 AND waist_cm <= 300)),
    hip_cm REAL CHECK (hip_cm IS NULL OR (hip_cm >= 10 AND hip_cm <= 300)),
    chest_cm REAL CHECK (chest_cm IS NULL OR (chest_cm >= 10 AND chest_cm <= 300)),
    arm_cm REAL CHECK (arm_cm IS NULL OR (arm_cm >= 10 AND arm_cm <= 300)),
    thigh_cm REAL CHECK (thigh_cm IS NULL OR (thigh_cm >= 10 AND thigh_cm <= 300)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'pending',
    CHECK (COALESCE(weight_kg, waist_cm, hip_cm, chest_cm, arm_cm, thigh_cm) IS NOT NULL)
  );
  CREATE INDEX IF NOT EXISTS idx_body_logs_date ON body_logs (log_date);
  CREATE INDEX IF NOT EXISTS idx_body_logs_sync ON body_logs (sync_status, updated_at);
  `,
  // 19: recipes ("Mis recetas"): ingredients by weight with copied values per 100 g, split into servings.
  `
  CREATE TABLE IF NOT EXISTS recipes (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
    servings INTEGER NOT NULL DEFAULT 1 CHECK (servings BETWEEN 1 AND 50),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'pending'
  );
  CREATE INDEX IF NOT EXISTS idx_recipes_sync ON recipes (sync_status, updated_at);

  CREATE TABLE IF NOT EXISTS recipe_ingredients (
    id TEXT PRIMARY KEY NOT NULL,
    recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
    position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
    amount_g REAL NOT NULL CHECK (amount_g > 0 AND amount_g <= 5000),
    kcal_100g REAL CHECK (kcal_100g IS NULL OR (kcal_100g >= 0 AND kcal_100g <= 900)),
    protein_100g REAL CHECK (protein_100g IS NULL OR (protein_100g >= 0 AND protein_100g <= 100)),
    carbs_100g REAL CHECK (carbs_100g IS NULL OR (carbs_100g >= 0 AND carbs_100g <= 100)),
    fat_100g REAL CHECK (fat_100g IS NULL OR (fat_100g >= 0 AND fat_100g <= 100)),
    source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','open_food_facts','ciqual')),
    external_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'pending'
  );
  CREATE INDEX IF NOT EXISTS idx_recipe_ingredients_recipe ON recipe_ingredients (recipe_id, position);
  CREATE INDEX IF NOT EXISTS idx_recipe_ingredients_sync ON recipe_ingredients (sync_status, updated_at);
  `,
  // 20: shopping list: manual items and recipe ingredients, optional quantity in g / ml / pieces.
  `
  CREATE TABLE IF NOT EXISTS shopping_items (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
    amount REAL CHECK (amount IS NULL OR (amount > 0 AND amount <= 100000)),
    unit TEXT CHECK (unit IS NULL OR unit IN ('g','ml','unit')),
    category TEXT NOT NULL DEFAULT 'other' CHECK (category IN ('produce','meatFish','dairyEggs','bakery','pantry','frozen','drinks','household','other')),
    checked INTEGER NOT NULL DEFAULT 0 CHECK (checked IN (0, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'pending',
    CHECK ((amount IS NULL) = (unit IS NULL)),
    CHECK (unit IS NOT 'unit' OR amount <= 999)
  );
  CREATE INDEX IF NOT EXISTS idx_shopping_items_sync ON shopping_items (sync_status, updated_at);
  `,
  // 21: weekly meal plan: a recipe (or free text) with servings in a day-and-meal slot.
  `
  CREATE TABLE IF NOT EXISTS meal_plan_items (
    id TEXT PRIMARY KEY NOT NULL,
    plan_date TEXT NOT NULL CHECK (plan_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    meal TEXT NOT NULL CHECK (meal IN ('breakfast','lunch','dinner','snack')),
    recipe_id TEXT,
    title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 80),
    servings REAL NOT NULL DEFAULT 1 CHECK (servings >= 0.5 AND servings <= 20),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'pending'
  );
  CREATE INDEX IF NOT EXISTS idx_meal_plan_items_date ON meal_plan_items (plan_date);
  CREATE INDEX IF NOT EXISTS idx_meal_plan_items_sync ON meal_plan_items (sync_status, updated_at);
  `,
  // 22: pantry at home: optional quantity in g / ml / pieces, place, optional user-typed date.
  `
  CREATE TABLE IF NOT EXISTS pantry_items (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
    amount REAL CHECK (amount IS NULL OR (amount > 0 AND amount <= 100000)),
    unit TEXT CHECK (unit IS NULL OR unit IN ('g','ml','unit')),
    location TEXT NOT NULL DEFAULT 'pantry' CHECK (location IN ('pantry','fridge','freezer')),
    expires_on TEXT CHECK (expires_on IS NULL OR expires_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'pending',
    CHECK ((amount IS NULL) = (unit IS NULL)),
    CHECK (unit IS NOT 'unit' OR amount <= 999)
  );
  CREATE INDEX IF NOT EXISTS idx_pantry_items_sync ON pantry_items (sync_status, updated_at);
  `,
  // 23: private journal: one entry per local date with optional mood / energy / stress (1–5) and a note.
  // Device-only for now (no sync_status): it never leaves the phone except in the user's own export.
  `
  CREATE TABLE IF NOT EXISTS journal_entries (
    id TEXT PRIMARY KEY NOT NULL,
    entry_date TEXT NOT NULL UNIQUE CHECK (entry_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    mood INTEGER CHECK (mood IS NULL OR mood BETWEEN 1 AND 5),
    energy INTEGER CHECK (energy IS NULL OR energy BETWEEN 1 AND 5),
    stress INTEGER CHECK (stress IS NULL OR stress BETWEEN 1 AND 5),
    note TEXT CHECK (note IS NULL OR length(note) <= 2000),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  `,
  // 24: progress photos: metadata only (the image file lives in the app's own folder). Device-only.
  `
  CREATE TABLE IF NOT EXISTS progress_photos (
    id TEXT PRIMARY KEY NOT NULL,
    taken_on TEXT NOT NULL CHECK (taken_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    pose TEXT NOT NULL DEFAULT 'front' CHECK (pose IN ('front','side','back','other')),
    file_name TEXT NOT NULL CHECK (length(file_name) BETWEEN 1 AND 80),
    note TEXT CHECK (note IS NULL OR length(note) <= 200),
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_progress_photos_date ON progress_photos (taken_on);
  `,
];

export async function migrate(db: Db): Promise<number> {
  await db.execAsync('PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []);
  let version = row?.user_version ?? 0;
  while (version < MIGRATIONS.length) {
    const sql = MIGRATIONS[version] as string;
    const next = version + 1;
    await db.withTransactionAsync(async () => {
      await db.execAsync(sql);
      await db.execAsync(`PRAGMA user_version = ${next}`);
    });
    version = next;
  }
  return version;
}
