import { buildExport, EXPORT_FORMAT, EXPORT_VERSION, exportFileName, pickPlainData, serializeExport, summarizeExport, type ExportInput, type ExportRows } from '../exportData';

const T = '2026-12-15T10:00:00.000Z';

function rows(): ExportRows {
  return {
    sessions: [
      { id: 's2', name: 'Pierna', status: 'completed', started_at: '2026-12-14T09:00:00.000Z', ended_at: '2026-12-14T10:00:00.000Z', notes: '', routine_id: 'r1', created_at: T, updated_at: T },
      { id: 's1', name: 'Pecho', status: 'completed', started_at: '2026-12-10T09:00:00.000Z', ended_at: null, notes: 'ok', routine_id: null, created_at: T, updated_at: T },
    ],
    workoutExercises: [
      { id: 'we2', session_id: 's1', exercise_id: 'push_up', position: 1, notes: '' },
      { id: 'we1', session_id: 's1', exercise_id: 'barbell_bench_press', position: 0, notes: '' },
      { id: 'orphan', session_id: 'deleted-session', exercise_id: 'push_up', position: 0, notes: '' },
    ],
    sets: [
      { id: 'x2', workout_exercise_id: 'we1', position: 1, set_type: 'working', weight_kg: 82.5, reps: 5, duration_seconds: null, distance_meters: null, rir: 1, rpe: null, completed: 1, completed_at: T },
      { id: 'x1', workout_exercise_id: 'we1', position: 0, set_type: 'warmup', weight_kg: 40, reps: 10, duration_seconds: null, distance_meters: null, rir: null, rpe: null, completed: 0, completed_at: null },
      { id: 'x3', workout_exercise_id: 'orphan', position: 0, set_type: 'working', weight_kg: null, reps: 12, duration_seconds: null, distance_meters: null, rir: null, rpe: null, completed: 1, completed_at: T },
    ],
    routines: [{ id: 'r1', name: 'Pierna A', notes: '', weekdays: 0b1000010, folder: 'Pierna', created_at: T, updated_at: T }],
    routineExercises: [{ id: 're1', routine_id: 'r1', exercise_id: 'unknown_id', position: 0, target_sets: 3, rep_min: 8, rep_max: 12, rest_seconds: 120, notes: '' }],
    diary: [
      { id: 'd2', entry_date: '2026-12-15', meal: 'lunch', name: 'Arroz', amount_g: 150, kcal: 195, protein_g: 4, carbs_g: 42, fat_g: 0.4, source: 'manual', external_id: null, created_at: '2026-12-15T13:00:00.000Z', updated_at: T },
      { id: 'd1', entry_date: '2026-12-14', meal: 'snack', name: 'Manzana', amount_g: null, kcal: null, protein_g: null, carbs_g: null, fat_g: null, source: 'open_food_facts', external_id: '8480000057105', created_at: '2026-12-15T20:00:00.000Z', updated_at: T },
    ],
    favorites: [
      { id: 'f2', exercise_id: 'push_up', created_at: '2026-12-15T09:00:00.000Z' },
      { id: 'f1', exercise_id: 'barbell_bench_press', created_at: '2026-12-14T09:00:00.000Z' },
      { id: 'f3', exercise_id: 'push_up', created_at: '2026-12-13T09:00:00.000Z' }, // same exercise saved on another device
    ],
    customExercises: [
      { id: '3f2504e0-4f89-41d3-9a0c-0305e82c3301', name: 'Press Hammer', primary_muscle: 'chest', equipment: 'machine', movement: 'horizontal_push', tracking: 'weight_reps', unilateral: 1, created_at: T, updated_at: T },
    ],
    waterLogs: [
      { id: 'w2', log_date: '2026-12-15', amount_ml: 500, created_at: '2026-12-15T12:00:00.000Z', updated_at: T },
      { id: 'w1', log_date: '2026-12-15', amount_ml: 250, created_at: '2026-12-15T08:00:00.000Z', updated_at: T },
    ],
    habits: [{ id: 'hb1', name: 'Leer', icon: 'book-outline', weekdays: 0b0000101, paused: 0, position: 0, created_at: T, updated_at: T }],
    habitLogs: [
      { habit_id: 'hb1', log_date: '2026-12-15' },
      { habit_id: 'hb1', log_date: '2026-12-14' },
      { habit_id: 'hb1', log_date: '2026-12-15' }, // same day checked on another device
    ],
    sleepLogs: [
      { id: 's2', night_date: '2026-12-15', bed_minutes: 1410, wake_minutes: 420, quality: 4, created_at: T, updated_at: '2026-12-15T09:00:00.000Z' },
      { id: 's1', night_date: '2026-12-15', bed_minutes: 1380, wake_minutes: 400, quality: null, created_at: T, updated_at: '2026-12-15T08:00:00.000Z' }, // older copy of the same night
      { id: 's0', night_date: '2026-12-14', bed_minutes: 30, wake_minutes: 480, quality: null, created_at: T, updated_at: T },
    ],
    journalEntries: [{ id: 'j1', entry_date: '2026-12-15', mood: 4, energy: null, stress: 2, note: 'Buen entreno', created_at: T, updated_at: T }],
    savedMeals: [{ id: 'sm1', name: 'Desayuno habitual', created_at: T, updated_at: T }],
    savedMealItems: [
      { saved_meal_id: 'sm1', position: 1, name: 'Café', amount_g: null, kcal: null, protein_g: null, carbs_g: null, fat_g: null, source: 'manual', external_id: null },
      { saved_meal_id: 'sm1', position: 0, name: 'Avena', amount_g: 60, kcal: 233, protein_g: 8, carbs_g: 36, fat_g: 4, source: 'ciqual', external_id: '9310' },
    ],
    customFoods: [{ id: 'cf1', name: 'Granola casera', brand: null, kcal_100g: 450, protein_100g: 12.5, carbs_100g: null, fat_100g: null, serving_g: 40, created_at: T, updated_at: T }],
    recipes: [{ id: 'rc1', name: 'Lentejas', servings: 4, created_at: T, updated_at: T }],
    mealPlanItems: [
      { id: 'mp2', plan_date: '2026-12-14', meal: 'dinner', recipe_id: null, title: 'Cena fuera', servings: 1, created_at: T, updated_at: T },
      { id: 'mp1', plan_date: '2026-12-14', meal: 'lunch', recipe_id: 'rc1', title: 'Lentejas', servings: 1.5, created_at: T, updated_at: T },
    ],
    pantryItems: [
      { id: 'pa2', name: 'Sal', amount: null, unit: null, location: 'pantry', expires_on: null, created_at: T, updated_at: T },
      { id: 'pa1', name: 'Leche', amount: 1000, unit: 'ml', location: 'fridge', expires_on: '2026-12-24', created_at: T, updated_at: T },
    ],
    shoppingItems: [
      { id: 'sh2', name: 'Pan', amount: null, unit: null, category: 'bakery', checked: 1, created_at: T, updated_at: T },
      { id: 'sh1', name: 'Leche', amount: 1500, unit: 'ml', category: 'dairyEggs', checked: 0, created_at: T, updated_at: T },
    ],
    recipeIngredients: [
      { recipe_id: 'rc1', position: 1, name: 'Sal', amount_g: 5, kcal_100g: null, protein_100g: null, carbs_100g: null, fat_100g: null, source: 'manual', external_id: null },
      { recipe_id: 'rc1', position: 0, name: 'Lentejas, secas', amount_g: 300, kcal_100g: 315, protein_100g: 24.6, carbs_100g: 46.3, fat_100g: 1.5, source: 'ciqual', external_id: '20504' },
    ],
    bodyLogs: [
      { id: 'b2', log_date: '2026-12-10', weight_kg: 82.5, waist_cm: null, hip_cm: null, chest_cm: null, arm_cm: null, thigh_cm: null, created_at: T, updated_at: '2026-12-10T08:00:00.000Z' },
      { id: 'b1', log_date: '2026-12-01', weight_kg: null, waist_cm: 86, hip_cm: null, chest_cm: null, arm_cm: 35, thigh_cm: null, created_at: T, updated_at: '2026-12-01T08:00:00.000Z' },
      { id: 'b0', log_date: '2026-12-10', weight_kg: 90, waist_cm: null, hip_cm: null, chest_cm: null, arm_cm: null, thigh_cm: null, created_at: T, updated_at: '2026-12-10T07:00:00.000Z' },
    ],
  };
}

function input(overrides: Partial<ExportInput> = {}): ExportInput {
  return {
    exportedAt: T,
    appVersion: '1.0.0',
    about: 'about',
    account: { userId: 'u1', email: 'a@example.test' },
    profile: { birthDate: '1990-01-01' },
    settings: { weightUnit: 'lb' },
    nutritionGoals: { targets: null },
    rows: rows(),
    exerciseName: (id) => (id === 'barbell_bench_press' ? 'Press de banca con barra' : id === 'push_up' ? 'Flexiones' : null),
    ...overrides,
  };
}

describe('buildExport', () => {
  it('is self-describing and keeps account, profile, settings and goals', () => {
    const data = buildExport(input());
    expect(data).toMatchObject({
      format: EXPORT_FORMAT,
      version: EXPORT_VERSION,
      exportedAt: T,
      appVersion: '1.0.0',
      account: { userId: 'u1', email: 'a@example.test' },
      profile: { birthDate: '1990-01-01' },
      settings: { weightUnit: 'lb' },
      nutritionGoals: { targets: null },
    });
    expect(buildExport(input({ account: null })).account).toBeNull();
  });

  it('nests exercises and sets under workouts in order, with catalog names, and drops orphans', () => {
    const { workouts } = buildExport(input());
    expect(workouts.map((w) => w.id)).toEqual(['s1', 's2']); // by start time
    const [chest] = workouts;
    expect(chest?.exercises.map((e) => [e.exerciseId, e.exerciseName])).toEqual([
      ['barbell_bench_press', 'Press de banca con barra'],
      ['push_up', 'Flexiones'],
    ]);
    expect(chest?.exercises[0]?.sets).toEqual([
      { position: 0, type: 'warmup', weightKg: 40, reps: 10, durationSeconds: null, distanceMeters: null, rir: null, rpe: null, side: null, completed: false, completedAt: null },
      { position: 1, type: 'working', weightKg: 82.5, reps: 5, durationSeconds: null, distanceMeters: null, rir: 1, rpe: null, side: null, completed: true, completedAt: T },
    ]);
    expect(workouts[1]?.exercises).toEqual([]);
    expect(JSON.stringify(workouts)).not.toContain('orphan');
  });

  it('keeps weights in kg whatever the display unit', () => {
    const data = buildExport(input({ settings: { weightUnit: 'lb' } }));
    expect(data.workouts[0]?.exercises[0]?.sets[1]?.weightKg).toBe(82.5);
  });

  it('exports routines (unknown exercise ids keep the id, name null) and the diary by date, unknown nutrients stay null', () => {
    const data = buildExport(input());
    expect(data.routines[0]).toMatchObject({ id: 'r1', plannedWeekdays: ['tuesday', 'sunday'], folder: 'Pierna', exercises: [{ exerciseId: 'unknown_id', exerciseName: null, targetSets: 3, repMin: 8, repMax: 12, restSeconds: 120 }] });
    expect(data.nutritionDiary.map((d) => d.id)).toEqual(['d1', 'd2']);
    expect(data.nutritionDiary[0]).toMatchObject({ date: '2026-12-14', kcal: null, proteinG: null, amountG: null, source: 'open_food_facts', openFoodFactsCode: '8480000057105' });
    expect(data.nutritionDiary[1]?.openFoodFactsCode).toBeNull();
    expect(data.nutritionDiary[1]).toMatchObject({ amountG: 150, kcal: 195, carbsG: 42, fatG: 0.4 });
  });

  it('exports favorite exercises once each, oldest first, with catalog names', () => {
    expect(buildExport(input()).favoriteExercises).toEqual([
      { exerciseId: 'push_up', exerciseName: 'Flexiones', addedAt: '2026-12-13T09:00:00.000Z' },
      { exerciseId: 'barbell_bench_press', exerciseName: 'Press de banca con barra', addedAt: '2026-12-14T09:00:00.000Z' },
    ]);
  });

  it('exports the user’s own exercises with the id workouts use for them', () => {
    expect(buildExport(input()).customExercises).toEqual([
      { exerciseId: 'custom_3f2504e04f8941d39a0c0305e82c3301', name: 'Press Hammer', primaryMuscle: 'chest', equipment: 'machine', movement: 'horizontal_push', tracking: 'weight_reps', unilateral: true, createdAt: T, updatedAt: T },
    ]);
  });

  it('does not leak sync bookkeeping columns', () => {
    const text = serializeExport(buildExport(input()));
    expect(text).not.toMatch(/sync_status|deleted_at|server_updated_at/);
  });
});

describe('summarizeExport / serializeExport', () => {
  it('counts what was exported', () => {
    expect(summarizeExport(buildExport(input()))).toEqual({ workouts: 2, sets: 2, routines: 1, diaryEntries: 2, waterLogs: 2, habits: 1, sleepNights: 2, journalDays: 1, savedMeals: 1, customFoods: 1, recipes: 1, shoppingItems: 2, plannedMeals: 2, pantryItems: 2, bodyEntries: 2, serverRecords: 'unavailable' });
    expect(buildExport(input()).habits).toEqual([
      { id: 'hb1', name: 'Leer', icon: 'book-outline', plannedWeekdays: ['monday', 'wednesday'], paused: false, createdAt: T, updatedAt: T, doneDates: ['2026-12-14', '2026-12-15'] },
    ]);
    expect(buildExport(input()).bodyLog).toEqual([
      { id: 'b1', date: '2026-12-01', weightKg: null, waistCm: 86, hipCm: null, chestCm: null, armCm: 35, thighCm: null, createdAt: T, updatedAt: '2026-12-01T08:00:00.000Z' },
      { id: 'b2', date: '2026-12-10', weightKg: 82.5, waistCm: null, hipCm: null, chestCm: null, armCm: null, thighCm: null, createdAt: T, updatedAt: '2026-12-10T08:00:00.000Z' },
    ]);
    expect(buildExport(input()).customFoods).toEqual([
      { id: 'cf1', name: 'Granola casera', brand: null, per100g: { kcal: 450, proteinG: 12.5, carbsG: null, fatG: null }, servingG: 40, createdAt: T, updatedAt: T },
    ]);
    expect(buildExport(input()).mealPlan).toEqual([
      { id: 'mp1', date: '2026-12-14', meal: 'lunch', recipeId: 'rc1', title: 'Lentejas', servings: 1.5, createdAt: T, updatedAt: T },
      { id: 'mp2', date: '2026-12-14', meal: 'dinner', recipeId: null, title: 'Cena fuera', servings: 1, createdAt: T, updatedAt: T },
    ]);
    expect(buildExport(input()).pantry).toEqual([
      { id: 'pa1', name: 'Leche', amount: 1000, unit: 'ml', location: 'fridge', expiresOn: '2026-12-24', createdAt: T, updatedAt: T },
      { id: 'pa2', name: 'Sal', amount: null, unit: null, location: 'pantry', expiresOn: null, createdAt: T, updatedAt: T },
    ]);
    expect(buildExport(input()).shoppingList).toEqual([
      { id: 'sh1', name: 'Leche', amount: 1500, unit: 'ml', category: 'dairyEggs', bought: false, createdAt: T, updatedAt: T },
      { id: 'sh2', name: 'Pan', amount: null, unit: null, category: 'bakery', bought: true, createdAt: T, updatedAt: T },
    ]);
    expect(buildExport(input()).recipes).toEqual([
      {
        id: 'rc1',
        name: 'Lentejas',
        servings: 4,
        createdAt: T,
        updatedAt: T,
        ingredients: [
          { name: 'Lentejas, secas', amountG: 300, per100g: { kcal: 315, proteinG: 24.6, carbsG: 46.3, fatG: 1.5 }, source: 'ciqual', externalId: '20504' },
          { name: 'Sal', amountG: 5, per100g: { kcal: null, proteinG: null, carbsG: null, fatG: null }, source: 'manual', externalId: null },
        ],
      },
    ]);
    expect(buildExport(input()).savedMeals).toEqual([
      {
        id: 'sm1',
        name: 'Desayuno habitual',
        createdAt: T,
        updatedAt: T,
        foods: [
          { name: 'Avena', amountG: 60, kcal: 233, proteinG: 8, carbsG: 36, fatG: 4, source: 'ciqual', externalId: '9310' },
          { name: 'Café', amountG: null, kcal: null, proteinG: null, carbsG: null, fatG: null, source: 'manual', externalId: null },
        ],
      },
    ]);
    expect(buildExport(input({ rows: { ...input().rows, progressPhotos: [{ id: 'ph1', taken_on: '2026-12-19', pose: 'front', note: null, created_at: T }] } })).progressPhotos).toEqual([
      { id: 'ph1', date: '2026-12-19', pose: 'front', note: null, createdAt: T },
    ]);
    expect(buildExport(input()).journal).toEqual([{ id: 'j1', date: '2026-12-15', mood: 4, energy: null, stress: 2, note: 'Buen entreno', createdAt: T, updatedAt: T }]);
    expect(buildExport(input()).sleepLog).toEqual([
      { id: 's0', date: '2026-12-14', bedtime: '00:30', wakeTime: '08:00', durationMinutes: 450, quality: null, createdAt: T, updatedAt: T },
      { id: 's2', date: '2026-12-15', bedtime: '23:30', wakeTime: '07:00', durationMinutes: 450, quality: 4, createdAt: T, updatedAt: '2026-12-15T09:00:00.000Z' },
    ]);
    expect(buildExport(input()).waterLog).toEqual([
      { id: 'w1', date: '2026-12-15', amountMl: 250, createdAt: '2026-12-15T08:00:00.000Z', updatedAt: T },
      { id: 'w2', date: '2026-12-15', amountMl: 500, createdAt: '2026-12-15T12:00:00.000Z', updatedAt: T },
    ]);
  });

  it('round-trips through JSON', () => {
    const data = buildExport(input());
    const text = serializeExport(data);
    expect(text.endsWith('\n')).toBe(true);
    expect(JSON.parse(text)).toEqual(data);
  });

  it('handles an empty device', () => {
    const empty: ExportRows = { sessions: [], workoutExercises: [], sets: [], routines: [], routineExercises: [], diary: [], favorites: [], customExercises: [] };
    expect(summarizeExport(buildExport(input({ rows: empty })))).toEqual({ workouts: 0, sets: 0, routines: 0, diaryEntries: 0, waterLogs: 0, habits: 0, sleepNights: 0, journalDays: 0, savedMeals: 0, customFoods: 0, recipes: 0, shoppingItems: 0, plannedMeals: 0, pantryItems: 0, bodyEntries: 0, serverRecords: 'unavailable' });
  });
});

describe('exportFileName', () => {
  it('uses the local date, zero-padded', () => {
    expect(exportFileName(new Date(2026, 0, 5, 23, 59))).toBe('fitgymness-export-2026-01-05.json');
    expect(exportFileName(new Date(2026, 11, 15, 0, 1))).toBe('fitgymness-export-2026-12-15.json');
  });
});

describe('pickPlainData', () => {
  it('keeps listed plain values and drops functions and undefined', () => {
    const store = { a: 1, b: null, c: { x: 1 }, fn: () => 1, u: undefined, secret: 'no' };
    expect(pickPlainData(store, ['a', 'b', 'c', 'fn', 'u'])).toEqual({ a: 1, b: null, c: { x: 1 } });
  });

  it('includes the server consent history sorted, and is honest when it could not be fetched', () => {
    const included = buildExport(
      input({
        serverRecords: {
          status: 'included',
          accountCreatedAt: '2026-12-01T09:00:00.000Z',
          consents: [
            { consent_type: 'health_data_processing', granted: false, document_version: 'draft-2026-12', created_at: '2026-12-10T10:00:00.000Z' },
            { consent_type: 'health_data_processing', granted: true, document_version: 'draft-2026-12', created_at: '2026-12-01T09:00:01.000Z' },
          ],
          aiUsage: [
            { feature: 'coach', status: 'ok', simulated: false, model: 'claude-sonnet-5-5', input_tokens: 900, output_tokens: 120, created_at: '2026-12-19T10:00:00.000Z' },
            { feature: 'coach', status: 'ok', simulated: true, model: 'mock', input_tokens: null, output_tokens: null, created_at: '2026-12-18T10:00:00.000Z' },
          ],
        },
        coach: { consentAt: '2026-12-18T09:00:00.000Z', messages: [{ role: 'user', text: 'hola' }] },
      }),
    );
    expect(included.serverRecords).toEqual({
      status: 'included',
      accountCreatedAt: '2026-12-01T09:00:00.000Z',
      consents: [
        { type: 'health_data_processing', granted: true, documentVersion: 'draft-2026-12', recordedAt: '2026-12-01T09:00:01.000Z' },
        { type: 'health_data_processing', granted: false, documentVersion: 'draft-2026-12', recordedAt: '2026-12-10T10:00:00.000Z' },
      ],
      aiUsage: [
        { feature: 'coach', status: 'ok', simulated: true, model: 'mock', inputTokens: null, outputTokens: null, recordedAt: '2026-12-18T10:00:00.000Z' },
        { feature: 'coach', status: 'ok', simulated: false, model: 'claude-sonnet-5-5', inputTokens: 900, outputTokens: 120, recordedAt: '2026-12-19T10:00:00.000Z' },
      ],
    });
    expect(included.coach).toEqual({ consentAt: '2026-12-18T09:00:00.000Z', messages: [{ role: 'user', text: 'hola' }] });
    expect(buildExport(input()).coach).toEqual({});
    expect(summarizeExport(included).serverRecords).toBe('included');
    expect(buildExport(input({ serverRecords: { status: 'unavailable' } })).serverRecords).toEqual({ status: 'unavailable' });
    expect(buildExport(input({ account: null })).serverRecords).toEqual({ status: 'notSignedIn' });
  });

  it('includes the social data sorted, and says when it could not be read', () => {
    const base = { status: 'included' as const, accountCreatedAt: null, consents: [] };
    const out = buildExport(
      input({
        serverRecords: {
          ...base,
          social: {
            profile: { handle: 'borja_fit', display_name: 'Borja', share_activity: true, created_at: '2026-12-19T10:00:00.000Z' },
            connections: [
              { handle: 'zoe', display_name: '', state: 'outgoing', since: '2026-12-19T11:00:00.000Z' },
              { handle: 'ana', display_name: 'Ana', state: 'friend', since: '2026-12-19T12:00:00.000Z' },
            ],
            blocked: [{ handle: 'troll', display_name: '', blocked_at: '2026-12-19T13:00:00.000Z' }],
            posts: [
              { kind: 'achievement', payload: { achievementId: 'workouts_1' }, occurred_at: '2026-12-19T12:00:00.000Z', created_at: '2026-12-19T12:01:00.000Z' },
              { kind: 'workout', payload: { name: 'Pierna', sets: 12 }, occurred_at: '2026-12-18T10:00:00.000Z', created_at: '2026-12-19T09:00:00.000Z' },
            ],
            supportsGiven: [{ event_id: 'e1', created_at: '2026-12-19T14:00:00.000Z' }],
          },
        },
      }),
    ).serverRecords;
    expect(out.status === 'included' && out.social).toMatchObject({
      status: 'included',
      profile: { handle: 'borja_fit', displayName: 'Borja', shareActivity: true },
      connections: [{ handle: 'ana', state: 'friend' }, { handle: 'zoe', state: 'outgoing' }],
      blocked: [{ handle: 'troll', blockedAt: '2026-12-19T13:00:00.000Z' }],
      posts: [{ kind: 'workout', content: { name: 'Pierna', sets: 12 } }, { kind: 'achievement' }],
      supportsGiven: [{ postId: 'e1', givenAt: '2026-12-19T14:00:00.000Z' }],
    });
    const failed = buildExport(input({ serverRecords: { ...base, social: null } })).serverRecords;
    expect(failed.status === 'included' && failed.social).toEqual({ status: 'unavailable' });
    const notTried = buildExport(input({ serverRecords: base })).serverRecords;
    expect(notTried).not.toHaveProperty('social');
  });
});

