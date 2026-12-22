/**
 * @jest-environment node
 *
 * Integration test against a real PostgREST + PostgreSQL with our migrations
 * and RLS. Skipped unless run through `npm run test:api` (supabase/tests/run-api.sh).
 */
import { PostgrestClient } from '@supabase/postgrest-js';
import type { SupabaseClient } from '@supabase/supabase-js';

import { migrate } from '@/db/migrations';
import { CustomExercisesRepository } from '@/features/exercises/data/customExercisesRepository';
import { FavoritesRepository } from '@/features/exercises/data/favoritesRepository';
import { customExerciseId } from '@/features/exercises/domain/customExercises';
import { HabitRepository } from '@/features/habits/data/habitRepository';
import { WaterRepository } from '@/features/hydration/data/waterRepository';
import { DiaryRepository } from '@/features/nutrition/data/diaryRepository';
import { deleteNutritionGoals, fetchNutritionGoals, recordBodyMetricsConsent, upsertNutritionGoals } from '@/features/nutrition/data/goalsRemote';
import { goalsFromRemote, type GoalsSnapshot } from '@/features/nutrition/domain/goalsSync';
import { fetchServerRecords } from '@/features/privacy/data/serverRecords';
import { RoutineRepository } from '@/features/routines/data/routineRepository';
import { CustomFoodRepository } from '@/features/nutrition/data/customFoodRepository';
import { MealPlanRepository } from '@/features/nutrition/data/mealPlanRepository';
import { PantryRepository } from '@/features/nutrition/data/pantryRepository';
import { RecipeRepository } from '@/features/nutrition/data/recipeRepository';
import { ShoppingRepository } from '@/features/nutrition/data/shoppingRepository';
import { SavedMealRepository } from '@/features/nutrition/data/savedMealRepository';
import { BodyRepository } from '@/features/body/data/bodyRepository';
import { EMPTY_BODY_VALUES } from '@/features/body/domain/body';
import { SleepRepository } from '@/features/sleep/data/sleepRepository';
import { WorkoutRepository } from '@/features/workouts/data/workoutRepository';
import { createTestDb } from '@/test/nodeSqlite';

import { pullChanges } from '../pullEngine';
import { createSupabaseSink, createSupabaseSource } from '../supabaseRemote';
import { pushPending } from '../syncEngine';

const API_URL = process.env.API_URL;
const SECRET = process.env.API_JWT_SECRET ?? '';
const ALICE = '11111111-1111-1111-1111-111111111111';
const BOB = '22222222-2222-2222-2222-222222222222';

// Minimal Node typings: the app's tsconfig deliberately has no @types/node.
interface NodeBuf { toString(encoding: string): string }
interface IncomingMessage { statusCode?: number; statusMessage?: string; headers: Record<string, string | string[] | undefined>; on(ev: 'data' | 'end', cb: (chunk: NodeBuf) => void): void }
interface ClientRequest { on(ev: 'error', cb: (e: Error) => void): void; write(body: string): void; end(): void }
const builtin = (process as unknown as { getBuiltinModule: (id: string) => unknown }).getBuiltinModule;
const Buf = (globalThis as unknown as { Buffer: { from(s: string): NodeBuf; concat(list: NodeBuf[]): NodeBuf } }).Buffer;
const { createHmac } = builtin('node:crypto') as { createHmac(alg: string, key: string): { update(s: string): { digest(enc: string): string } } };
const http = builtin('node:http') as {
  request(url: string, opts: { method: string; headers: Record<string, string> }, cb: (res: IncomingMessage) => void): ClientRequest;
};

const b64 = (o: object) => Buf.from(JSON.stringify(o)).toString('base64url');
function jwt(sub: string): string {
  const head = b64({ alg: 'HS256', typ: 'JWT' });
  const body = b64({ sub, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 600 });
  const sig = createHmac('sha256', SECRET).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}
/**
 * jest-expo replaces global fetch with a mock, so the test talks HTTP through
 * node:http directly (only what postgrest-js uses of a Response).
 */
const nodeFetch = (input: RequestInfo | URL, init: RequestInit = {}) =>
  new Promise<Response>((resolve, reject) => {
    const headers: Record<string, string> = {};
    new Headers(init.headers).forEach((v, k) => (headers[k] = v));
    const req = http.request(String(input), { method: init.method ?? 'GET', headers }, (res) => {
      const chunks: NodeBuf[] = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const body = Buf.concat(chunks).toString('utf8');
        const status = res.statusCode ?? 0;
        resolve({
          ok: status >= 200 && status < 300,
          status,
          statusText: res.statusMessage ?? '',
          headers: { get: (k: string) => (res.headers[k.toLowerCase()] as string | undefined) ?? null },
          text: async () => body,
          json: async () => JSON.parse(body),
        } as unknown as Response);
      });
    });
    req.on('error', reject);
    if (init.body != null) req.write(String(init.body));
    req.end();
  });

const clientFor = (sub: string) =>
  new PostgrestClient(API_URL as string, { headers: { Authorization: `Bearer ${jwt(sub)}` }, fetch: nodeFetch as typeof fetch }) as unknown as Pick<SupabaseClient, 'from' | 'rpc'>;

let seq = 0;
async function device() {
  const db = createTestDb();
  await migrate(db);
  const tag = (++seq).toString(16).padStart(4, '0');
  let n = 0;
  let clock = Date.parse('2026-12-01T10:00:00.000Z') + seq * 3_600_000;
  const deps = {
    newId: () => `0000${tag}-0000-4000-8000-${(++n).toString(16).padStart(12, '0')}`,
    nowIso: () => new Date((clock += 1000)).toISOString(),
  };
  return { db, workouts: new WorkoutRepository(db, deps), routines: new RoutineRepository(db, deps), diary: new DiaryRepository(db, deps), favorites: new FavoritesRepository(db, deps), custom: new CustomExercisesRepository(db, deps), water: new WaterRepository(db, deps), habits: new HabitRepository(db, deps), sleep: new SleepRepository(db, deps), saved: new SavedMealRepository(db, deps), foods: new CustomFoodRepository(db, deps), body: new BodyRepository(db, deps), recipes: new RecipeRepository(db, deps), shopping: new ShoppingRepository(db, deps), plan: new MealPlanRepository(db, deps), pantry: new PantryRepository(db, deps), deps };
}

const d = API_URL ? describe : describe.skip;

d('sync against PostgREST + RLS', () => {
  it('pushes from one device and restores on another; other users see nothing', async () => {
    const a = await device();
    const group = a.deps.newId();
    const routineId = await a.routines.save({
      id: null, name: 'Push A', notes: '', weekdays: 0b0010101, folder: 'Empuje',
      exercises: [{ id: a.deps.newId(), exerciseId: 'barbell_bench_press', position: 0, targetSets: 3, repMin: 6, repMax: 10, restSeconds: 120, notes: 'Agarre medio', supersetId: group }],
    });
    const s = await a.workouts.startSession('Push A', routineId);
    const we = await a.workouts.addExercise(s.id, 'barbell_bench_press', group);
    await a.workouts.setExerciseNotes(we, 'Hombros atrás');
    const customRow = await a.custom.add({ name: 'Press Hammer', primaryMuscle: 'chest', equipment: 'machine', movement: 'horizontal_push', tracking: 'weight_reps', unilateral: true });
    const customId = customExerciseId(customRow);
    await a.workouts.addExercise(s.id, customId, group);
    for (const reps of [8, 7, 6]) {
      const id = await a.workouts.addSet(we, { weightKg: 82.5, reps });
      await a.workouts.updateSet(id, { completed: true, rir: 2, side: reps === 7 ? 'left' : null });
    }
    await a.workouts.finishSession(s.id);
    const oatsId = await a.diary.add('2026-12-15', { name: 'Avena', meal: 'breakfast', amountG: 60, kcal: 233.4, proteinG: 8.1, carbsG: 35.8, fatG: 4.2 });
    const appleId = await a.diary.add('2026-12-15', { name: 'Manzana', meal: 'snack', amountG: null, kcal: null, proteinG: null, carbsG: null, fatG: null });
    const turkeyId = await a.diary.add(
      '2026-12-15',
      { name: 'Pechuga de Pavo Cocida 92% (MERCADONA)', meal: 'dinner', amountG: 100, kcal: 89, proteinG: 19.5, carbsG: 0.9, fatG: 1.3 },
      { source: 'open_food_facts', externalId: '8480000057105' },
    );
    const riceId = await a.diary.add(
      '2026-12-15',
      { name: 'Arroz blanco, cocido sin sal', meal: 'lunch', amountG: 200, kcal: 310, proteinG: 6.6, carbsG: 66.4, fatG: 1.4 },
      { source: 'ciqual', externalId: '9104' },
    );
    await a.favorites.set('barbell_bench_press', true);
    await a.favorites.set('plank', true);
    await a.favorites.set('plank', false);
    const glassId = await a.water.add('2026-12-15', 250);
    const bottleId = await a.water.add('2026-12-15', 500);
    await a.water.remove(bottleId);
    const habitId = await a.habits.save(null, { name: 'Estirar', icon: 'body-outline', weekdays: 0b0010101, paused: false });
    await a.habits.setDone(habitId, '2026-12-14', true);
    await a.habits.setDone(habitId, '2026-12-15', true);
    await a.habits.setDone(habitId, '2026-12-15', false);
    await a.sleep.save('2026-12-15', { bedMinutes: 1410, wakeMinutes: 420, quality: 4 });
    await a.sleep.save('2026-12-14', { bedMinutes: 30, wakeMinutes: 480, quality: null });
    await a.sleep.remove('2026-12-14');
    await a.body.save('2026-12-15', { ...EMPTY_BODY_VALUES, weight: 81.65, waist: 86.5 });
    await a.saved.create('Desayuno', [
      { name: 'Avena', amountG: 60, kcal: 233.4, proteinG: 8.1, carbsG: 35.8, fatG: 4.2, source: 'ciqual', externalId: '9310' },
      { name: 'Café', amountG: null, kcal: null, proteinG: null, carbsG: null, fatG: null, source: 'manual', externalId: null },
    ]);
    const gone = await a.saved.create('Borrada', [{ name: 'Pan', amountG: 40, kcal: 100, proteinG: null, carbsG: null, fatG: null, source: 'manual', externalId: null }]);
    await a.saved.remove(gone);
    await a.foods.save(null, { name: 'Granola casera', brand: 'Mía', per100g: { kcal: 450, proteinG: 12.5, carbsG: 60, fatG: null }, servingG: 40 });
    const lentils = { id: a.deps.newId(), name: 'Lentejas, secas', amountG: 300, per100g: { kcal: 315, proteinG: 24.6, carbsG: 46.3, fatG: 1.5 }, source: 'ciqual' as const, externalId: '20504' };
    const salt = { id: a.deps.newId(), name: 'Sal', amountG: 5, per100g: { kcal: null, proteinG: null, carbsG: null, fatG: null }, source: 'manual' as const, externalId: null };
    const oil = { id: a.deps.newId(), name: 'Aceite', amountG: 12.5, per100g: { kcal: 900, proteinG: 0, carbsG: 0, fatG: 100 }, source: 'manual' as const, externalId: null };
    const recipeId = await a.recipes.save({ id: null, name: 'Lentejas', servings: 4, ingredients: [lentils, salt, oil] });
    await a.recipes.save({ id: recipeId, name: 'Lentejas', servings: 4, ingredients: [lentils, oil] }); // salt removed
    await a.shopping.add([{ name: 'Leche', amount: 1500, unit: 'ml', category: 'dairyEggs' }, { name: 'Pan', amount: null, unit: null, category: 'bakery' }]);
    await a.plan.add([{ date: '2026-12-14', meal: 'lunch', recipeId, title: 'Lentejas', servings: 1.5 }, { date: '2026-12-20', meal: 'dinner', recipeId: null, title: 'Cena fuera', servings: 1 }]);
    await a.pantry.add([{ name: 'Leche', amount: 1000, unit: 'ml', location: 'fridge', expiresOn: '2026-12-24' }, { name: 'Sal', amount: null, unit: null, location: 'pantry', expiresOn: null }]);
    await a.shopping.setChecked((await a.shopping.list()).find((i) => i.name === 'Pan')!.id, true);

    const pushed = await pushPending(a.db, createSupabaseSink(clientFor(ALICE)));
    expect(pushed).toEqual({ pushed: 39, requeued: 0 });
    // Idempotent: pushing the same rows again is harmless.
    await a.db.runAsync("UPDATE workout_sets SET sync_status = 'pending'", []);
    await pushPending(a.db, createSupabaseSink(clientFor(ALICE)));

    // New device, same account. pageSize 1 forces keyset paging over rows that
    // share one server_updated_at (they were written in a single upsert).
    const b = await device();
    const res = await pullChanges(b.db, createSupabaseSource(clientFor(ALICE)), { pageSize: 1 });
    expect(res.applied).toBe(39);
    expect(await b.plan.list('2026-12-14', '2026-12-20')).toEqual(await a.plan.list('2026-12-14', '2026-12-20'));
    expect(await b.pantry.list()).toEqual(await a.pantry.list());
    expect(await b.shopping.list()).toEqual(await a.shopping.list());
    expect(await b.recipes.get(recipeId)).toMatchObject({ name: 'Lentejas', servings: 4, ingredients: [lentils, oil] }); // the removed salt stays removed
    expect(await b.foods.list()).toMatchObject([{ name: 'Granola casera', brand: 'Mía', per100g: { kcal: 450, proteinG: 12.5, carbsG: 60, fatG: null }, servingG: 40 }]);
    expect((await b.saved.list()).map((m) => [m.name, m.items.map((i) => [i.name, i.kcal, i.source, i.externalId])])).toEqual([
      ['Desayuno', [['Avena', 233.4, 'ciqual', '9310'], ['Café', null, 'manual', null]]],
    ]);
    expect(await b.body.get('2026-12-15')).toMatchObject({ weight: 81.65, waist: 86.5, hip: null });
    expect((await b.sleep.listBetween('2026-12-01', '2026-12-31')).map((l) => [l.date, l.bedMinutes, l.wakeMinutes, l.quality])).toEqual([['2026-12-15', 1410, 420, 4]]);
    expect(await b.habits.list()).toEqual([{ id: habitId, name: 'Estirar', icon: 'body-outline', weekdays: 0b0010101, paused: false, position: 0 }]);
    expect(await b.habits.doneBetween('2026-12-14', '2026-12-20')).toEqual(new Map([[habitId, new Set(['2026-12-14'])]]));
    expect((await b.water.listDay('2026-12-15')).map((l) => [l.id, l.amountMl])).toEqual([[glassId, 250]]); // the deleted drink stays deleted
    expect(await b.custom.listAll()).toEqual([{ id: customRow, name: 'Press Hammer', primaryMuscle: 'chest', equipment: 'machine', movement: 'horizontal_push', tracking: 'weight_reps', unilateral: true, deletedAt: null }]);
    expect(await b.favorites.listIds()).toEqual(['barbell_bench_press']); // the removed favorite stays removed
    expect((await b.diary.listDay('2026-12-15')).map((e) => [e.id, e.name, e.kcal, e.proteinG, e.amountG])).toEqual([
      [oatsId, 'Avena', 233.4, 8.1, 60],
      [appleId, 'Manzana', null, null, null],
      [turkeyId, 'Pechuga de Pavo Cocida 92% (MERCADONA)', 89, 19.5, 100],
      [riceId, 'Arroz blanco, cocido sin sal', 310, 6.6, 200],
    ]);
    expect((await b.diary.get(turkeyId))?.externalId).toBe('8480000057105');
    expect(await b.diary.get(riceId)).toMatchObject({ source: 'ciqual', externalId: '9104' });
    expect((await b.diary.get(appleId))).toMatchObject({ source: 'manual', externalId: null });
    const restored = await b.workouts.getSession(s.id);
    expect(restored?.routineId).toBe(routineId);
    expect(restored?.exercises.map((e) => e.exerciseId)).toEqual(['barbell_bench_press', customId]);
    expect(restored?.exercises[0]?.sets.map((x) => [x.weightKg, x.reps, x.rir, x.side, x.completed])).toEqual([
      [82.5, 8, 2, null, true],
      [82.5, 7, 2, 'left', true],
      [82.5, 6, 2, null, true],
    ]);
    expect((await b.routines.get(routineId))?.weekdays).toBe(0b0010101);
    expect((await b.routines.get(routineId))?.folder).toBe('Empuje');
    expect((await b.routines.get(routineId))?.exercises[0]).toMatchObject({ targetSets: 3, repMin: 6, repMax: 10, restSeconds: 120, notes: 'Agarre medio', supersetId: group });
    expect(restored?.exercises.map((e) => [e.supersetId, e.notes])).toEqual([
      [group, 'Hombros atrás'],
      [group, ''],
    ]);

    // Bob's device gets nothing.
    const bobDevice = await device();
    expect(await pullChanges(bobDevice.db, createSupabaseSource(clientFor(BOB)))).toEqual({ received: 0, applied: 0 });

    // An edit made on device B reaches device A on its next pull.
    await b.workouts.renameSession(s.id, 'Push A (heavy)');
    await pushPending(b.db, createSupabaseSink(clientFor(ALICE)));
    const back = await pullChanges(a.db, createSupabaseSource(clientFor(ALICE)));
    expect(back.applied).toBeGreaterThanOrEqual(1);
    expect((await a.workouts.getSession(s.id))?.name).toBe('Push A (heavy)');
    for (const x of [a, b, bobDevice]) x.db.close();
  });

  it('rejects writes into another user’s data', async () => {
    const a = await device();
    const s = await a.workouts.startSession('Mine');
    await pushPending(a.db, createSupabaseSink(clientFor(ALICE)));
    // Bob tries to upsert a row with Alice's session id.
    const bobSink = createSupabaseSink(clientFor(BOB));
    await expect(
      bobSink.upsert('workout_sessions', [{ id: s.id, name: 'stolen', status: 'active', started_at: new Date().toISOString(), ended_at: null, notes: '', routine_id: null, created_at: new Date().toISOString(), updated_at: '2030-01-01T00:00:00.000Z', deleted_at: null }]),
    ).rejects.toThrow();
    a.db.close();
  });

  it('exports only the caller\'s consent history', async () => {
    const alice = clientFor(ALICE);
    const bob = clientFor(BOB);
    const ins = await alice.from('consents').insert({ consent_type: 'health_data_processing', granted: true, document_version: 'draft-2026-12' });
    expect(ins.error).toBeNull();
    await bob.from('consents').insert({ consent_type: 'marketing', granted: false, document_version: 'draft-2026-12' });
    const records = await fetchServerRecords(alice, '2026-12-01T09:00:00+00:00');
    expect(records.status).toBe('included');
    if (records.status !== 'included') return;
    expect(records.accountCreatedAt).toBe('2026-12-01T09:00:00.000Z');
    expect(records.consents.map((c) => [c.consent_type, c.granted])).toEqual([['health_data_processing', true]]);
    expect(records.consents[0]?.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(records.aiUsage).toEqual([]);
    expect(records.social).toEqual({ profile: null, connections: [], blocked: [], posts: [], supportsGiven: [], rivalryOptIn: false, rivalries: [], rivalryMuted: [], notifications: null, pushDevices: [] });
    const offline = await fetchServerRecords({ from: () => { throw new Error('network down'); } } as unknown as Parameters<typeof fetchServerRecords>[0], null);
    expect(offline).toEqual({ status: 'unavailable' });
  });

  it('syncs calculator data with its own consent, owner-only, newest copy wins, deletable', async () => {
    const alice = clientFor(ALICE);
    const bob = clientFor(BOB);
    const snap: GoalsSnapshot = {
      inputs: { sex: 'female', heightCm: 165.5, weightKg: 61.25, activity: 'moderate', goal: 'lose', pace: 'gentle' },
      screening: 'clear',
      targets: { kcal: 1850, proteinG: 120, carbsG: 190, fatG: 62, method: 'manual', setAt: '2026-12-16T10:00:00.000Z' },
    };
    await recordBodyMetricsConsent(alice, true);
    await upsertNutritionGoals(alice, ALICE, snap, '2026-12-16T10:00:00.000Z');
    const row = await fetchNutritionGoals(alice, ALICE);
    expect(row).not.toBeNull();
    expect(goalsFromRemote(row!)).toEqual(snap);
    // Other users see and change nothing.
    expect(await fetchNutritionGoals(bob, ALICE)).toBeNull();
    await deleteNutritionGoals(bob, ALICE);
    await expect(upsertNutritionGoals(bob, ALICE, snap, '2030-01-01T00:00:00.000Z')).rejects.toThrow();
    // An older copy (another device) does not overwrite the newer one.
    await upsertNutritionGoals(alice, ALICE, { ...snap, inputs: { ...snap.inputs, weightKg: 80 } }, '2026-12-15T10:00:00.000Z');
    expect(goalsFromRemote((await fetchNutritionGoals(alice, ALICE))!).inputs.weightKg).toBe(61.25);
    // Withdrawal: the owner deletes the copy and the audit trail records it.
    await deleteNutritionGoals(alice, ALICE);
    await recordBodyMetricsConsent(alice, false);
    expect(await fetchNutritionGoals(alice, ALICE)).toBeNull();
    const consents = await alice.from('consents').select('consent_type, granted').eq('consent_type', 'body_metrics_sync').order('created_at');
    expect(consents.data).toEqual([{ consent_type: 'body_metrics_sync', granted: true }, { consent_type: 'body_metrics_sync', granted: false }]);
  });
});
