/**
 * @jest-environment node
 */
import { migrate } from '@/db/migrations';
import { DiaryRepository } from '@/features/nutrition/data/diaryRepository';
import { RoutineRepository } from '@/features/routines/data/routineRepository';
import { WorkoutRepository } from '@/features/workouts/data/workoutRepository';
import { createTestDb } from '@/test/nodeSqlite';

import { pullChanges, pullCursorKey, toIsoMs, toLocalRow, type PullCursor, type RemoteSource } from '../pullEngine';
import { COLUMNS, getMeta, pushPending, type RemoteSink, type SyncTable } from '../syncEngine';

/**
 * Fake Supabase: stores rows like Postgres would return them (booleans,
 * numeric strings, microsecond "+00:00" timestamps) and serves a keyset feed.
 */
function fakeServer() {
  const tables = new Map<SyncTable, Map<string, Record<string, unknown>>>();
  const table = (t: SyncTable) => {
    if (!tables.has(t)) tables.set(t, new Map());
    return tables.get(t)!;
  };
  let tick = Date.parse('2026-12-10T08:00:00.000Z');
  const serverNow = () => new Date((tick += 1000)).toISOString().replace('Z', '123+00:00');
  const toPg = (iso: unknown) => (iso == null ? null : String(iso).replace('Z', '000+00:00'));
  const sink: RemoteSink = {
    upsert: async (t, rows) => {
      for (const r of rows) {
        const existing = table(t).get(String(r.id));
        if (existing && Date.parse(String(existing.updated_at)) > Date.parse(String(r.updated_at))) continue;
        const pg: Record<string, unknown> = { ...r, user_id: 'u1', server_updated_at: serverNow() };
        for (const k of ['created_at', 'updated_at', 'deleted_at', 'started_at', 'ended_at', 'completed_at']) if (k in pg) pg[k] = toPg(pg[k]);
        if (t === 'workout_sets' && pg.weight_kg != null) pg.weight_kg = Number(pg.weight_kg).toFixed(3); // numeric → string
        if (t === 'diary_entries') for (const k of ['kcal', 'protein_g', 'carbs_g', 'fat_g', 'amount_g']) if (pg[k] != null) pg[k] = String(pg[k]);
        table(t).set(String(r.id), pg);
      }
    },
  };
  const pages: { table: SyncTable; after: PullCursor }[] = [];
  const source: RemoteSource = {
    fetchPage: async (t, after, limit) => {
      pages.push({ table: t, after });
      const key = (r: Record<string, unknown>) => [Date.parse(String(r.server_updated_at)), String(r.id)] as const;
      const a = [Date.parse(after.ts), after.id] as const;
      return [...table(t).values()]
        .filter((r) => {
          const k = key(r);
          return k[0] > a[0] || (k[0] === a[0] && k[1] > a[1]);
        })
        .sort((x, y) => {
          const kx = key(x);
          const ky = key(y);
          return kx[0] - ky[0] || (kx[1] < ky[1] ? -1 : kx[1] > ky[1] ? 1 : 0);
        })
        .slice(0, limit);
    },
  };
  /** Simulates another device editing a row directly on the server. */
  const editOnServer = (t: SyncTable, id: string, patch: Record<string, unknown>) => {
    const row = table(t).get(id)!;
    table(t).set(id, { ...row, ...patch, server_updated_at: serverNow() });
  };
  return { sink, source, pages, editOnServer, table };
}

async function device(prefix: string) {
  const db = createTestDb();
  await migrate(db);
  let n = 0;
  let clock = Date.parse('2026-12-01T10:00:00.000Z');
  const deps = { newId: () => `${prefix}-${String(++n).padStart(4, '0')}`, nowIso: () => new Date((clock += 1000)).toISOString() };
  return { db, workouts: new WorkoutRepository(db, deps), routines: new RoutineRepository(db, deps), diary: new DiaryRepository(db, deps) };
}

async function logWorkout(repo: WorkoutRepository) {
  const s = await repo.startSession('Push');
  const we = await repo.addExercise(s.id, 'barbell_bench_press');
  const set = await repo.addSet(we, { weightKg: 82.5, reps: 8 });
  await repo.updateSet(set, { completed: true, rir: 2 });
  await repo.finishSession(s.id);
  return { sessionId: s.id, setId: set };
}

describe('row mapping', () => {
  it('normalizes Postgres values to the app format', () => {
    expect(toIsoMs('2026-12-01T10:00:00.123456+00:00')).toBe('2026-12-01T10:00:00.123Z');
    expect(toIsoMs(null)).toBeNull();
    expect(() => toIsoMs('nope')).toThrow();
    const row = toLocalRow('workout_sets', {
      id: 'x', workout_exercise_id: 'y', position: 0, set_type: 'working', weight_kg: '82.500', reps: 8,
      duration_seconds: null, distance_meters: null, rir: '2.0', rpe: null, side: 'right', completed: true,
      completed_at: '2026-12-01T10:00:05+00:00', created_at: '2026-12-01T10:00:00+00:00', updated_at: '2026-12-01T10:00:05+00:00',
      deleted_at: null, user_id: 'u1', server_updated_at: 'ignored',
    });
    expect(row).toEqual(['x', 'y', 0, 'working', 82.5, 8, null, null, 2, null, 'right', 1, '2026-12-01T10:00:05.000Z', '2026-12-01T10:00:00.000Z', '2026-12-01T10:00:05.000Z', null]);
    const custom = toLocalRow('custom_exercises', {
      id: 'c', name: 'Remo', primary_muscle: 'back', equipment: 'cable', movement: 'horizontal_pull', tracking: 'weight_reps',
      unilateral: true, created_at: '2026-12-01T10:00:00+00:00', updated_at: '2026-12-01T10:00:00+00:00', deleted_at: null,
    });
    expect(custom[6]).toBe(1);
  });
});

describe('pullChanges', () => {
  it('restores the nutrition diary, keeping unknown values unknown', async () => {
    const server = fakeServer();
    const a = await device('a');
    const full = await a.diary.add('2026-12-15', { name: 'Avena', meal: 'breakfast', amountG: 60, kcal: 233.4, proteinG: 8.1, carbsG: 35.8, fatG: 4.2 });
    const bare = await a.diary.add('2026-12-15', { name: 'Manzana', meal: 'snack', amountG: null, kcal: null, proteinG: null, carbsG: null, fatG: null });
    await pushPending(a.db, server.sink);
    expect(server.table('diary_entries').size).toBe(2);

    const b = await device('b');
    await pullChanges(b.db, server.source);
    const day = await b.diary.listDay('2026-12-15');
    expect(day.map((e) => e.id)).toEqual([full, bare]);
    expect(day[0]).toMatchObject({ kcal: 233.4, proteinG: 8.1, amountG: 60, meal: 'breakfast' });
    expect(day[1]).toMatchObject({ kcal: null, proteinG: null, carbsG: null, fatG: null, amountG: null });

    await a.diary.remove(bare);
    await pushPending(a.db, server.sink);
    await pullChanges(b.db, server.source);
    expect((await b.diary.listDay('2026-12-15')).map((e) => e.id)).toEqual([full]);
    a.db.close();
    b.db.close();
  });


  it('restores workouts and routines on a fresh device', async () => {
    const server = fakeServer();
    const a = await device('a');
    const { sessionId } = await logWorkout(a.workouts);
    const routineId = await a.routines.save({
      id: null, name: 'Push A', notes: '', weekdays: 0, folder: '',
      exercises: [{ id: 'a-r1', exerciseId: 'barbell_bench_press', position: 0, targetSets: 3, repMin: 6, repMax: 10, restSeconds: 120, notes: '', supersetId: null }],
    });
    await pushPending(a.db, server.sink);

    const b = await device('b');
    const res = await pullChanges(b.db, server.source);
    expect(res).toEqual({ received: 5, applied: 5 });
    const restored = await b.workouts.getSession(sessionId);
    expect(restored?.exercises[0]?.sets[0]).toMatchObject({ weightKg: 82.5, reps: 8, rir: 2, completed: true });
    expect((await b.workouts.listCompletedSessions()).map((s) => s.volumeKg)).toEqual([660]);
    expect((await b.routines.get(routineId))?.exercises[0]).toMatchObject({ targetSets: 3, repMin: 6, repMax: 10, restSeconds: 120 });
    // Pulled rows are not re-uploaded.
    const pending = await b.db.getFirstAsync<{ c: number }>("SELECT COUNT(*) AS c FROM workout_sets WHERE sync_status = 'pending'", []);
    expect(pending?.c).toBe(0);
    a.db.close();
    b.db.close();
  });

  it('is incremental and idempotent', async () => {
    const server = fakeServer();
    const a = await device('a');
    await logWorkout(a.workouts);
    await pushPending(a.db, server.sink);
    const b = await device('b');
    await pullChanges(b.db, server.source);
    expect(await getMeta(b.db, pullCursorKey('workout_sets'))).toMatch(/Z$/);

    // Cursor is stored at ms precision, so at most the boundary row per table is re-read.
    const again = await pullChanges(b.db, server.source, { overlapMs: 0 });
    expect(again.applied).toBe(0);
    expect(again.received).toBeLessThanOrEqual(3);
    // With an overlap window rows are re-read but nothing changes.
    const overlap = await pullChanges(b.db, server.source);
    expect(overlap.applied).toBe(0);
    a.db.close();
    b.db.close();
  });

  it('applies newer server edits, propagates soft deletes, and keeps newer local edits', async () => {
    const server = fakeServer();
    const a = await device('a');
    const { sessionId, setId } = await logWorkout(a.workouts);
    await pushPending(a.db, server.sink);
    const b = await device('b');
    await pullChanges(b.db, server.source);

    // Another device renames the session (newer) and deletes the set.
    server.editOnServer('workout_sessions', sessionId, { name: 'Push day', updated_at: '2026-12-02T09:00:00.000000+00:00' });
    server.editOnServer('workout_sets', setId, { deleted_at: '2026-12-02T09:00:00+00:00', updated_at: '2026-12-02T09:00:00+00:00' });
    await pullChanges(b.db, server.source);
    const s = await b.workouts.getSession(sessionId);
    expect(s?.name).toBe('Push day');
    expect(s?.exercises[0]?.sets).toHaveLength(0);

    // Local edit newer than the server copy survives a pull and stays pending.
    await b.db.runAsync("UPDATE workout_sessions SET name = 'Local', updated_at = '2026-12-03T00:00:00.000Z', sync_status = 'pending' WHERE id = ?", [sessionId]);
    server.editOnServer('workout_sessions', sessionId, { notes: 'older', updated_at: '2026-12-02T10:00:00+00:00' });
    await pullChanges(b.db, server.source);
    const row = await b.db.getFirstAsync<{ name: string; sync_status: string }>('SELECT name, sync_status FROM workout_sessions WHERE id = ?', [sessionId]);
    expect(row).toEqual({ name: 'Local', sync_status: 'pending' });
    a.db.close();
    b.db.close();
  });

  it('pages by (server_updated_at, id) without skipping rows that share a timestamp', async () => {
    const server = fakeServer();
    const a = await device('a');
    for (let i = 0; i < 3; i++) await logWorkout(a.workouts);
    await pushPending(a.db, server.sink);
    // Force every set onto the same server timestamp.
    for (const id of server.table('workout_sets').keys()) server.editOnServer('workout_sets', id, {});
    const same = '2026-12-10T09:00:00.000000+00:00';
    for (const [id, r] of server.table('workout_sets')) server.table('workout_sets').set(id, { ...r, server_updated_at: same });

    const b = await device('b');
    const res = await pullChanges(b.db, server.source, { pageSize: 1 });
    expect(res.received).toBe(9);
    const sets = await b.db.getFirstAsync<{ c: number }>('SELECT COUNT(*) AS c FROM workout_sets', []);
    expect(sets?.c).toBe(3);
    a.db.close();
    b.db.close();
  });

  it('leaves no partial page and no cursor advance when the server fails', async () => {
    const server = fakeServer();
    const a = await device('a');
    await logWorkout(a.workouts);
    await pushPending(a.db, server.sink);
    const b = await device('b');
    const failing: RemoteSource = {
      fetchPage: async (t, after, limit) => {
        if (t === 'workout_sets') throw new Error('network down');
        return server.source.fetchPage(t, after, limit);
      },
    };
    await expect(pullChanges(b.db, failing)).rejects.toThrow('network down');
    expect(await getMeta(b.db, pullCursorKey('workout_sets'))).toBeNull();
    const res = await pullChanges(b.db, server.source);
    expect(res.applied).toBe(1); // only the missing set; the rest were already applied
    a.db.close();
    b.db.close();
  });

  it('fills new NOT NULL columns with their default when the server does not send them yet', () => {
    const base = { id: 'x', name: 'R', notes: '', created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z', deleted_at: null };
    expect(toLocalRow('routines', base)[COLUMNS.routines.indexOf('weekdays')]).toBe(0);
    expect(toLocalRow('routines', base)[COLUMNS.routines.indexOf('folder')]).toBe('');
    expect(toLocalRow('routines', { ...base, weekdays: 21 })[COLUMNS.routines.indexOf('weekdays')]).toBe(21);
  });

  it('fails instead of looping when the source repeats a page', async () => {
    const b = await device('b');
    const row = { id: 'x', name: 'R', notes: '', created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z', deleted_at: null, server_updated_at: '2026-12-01T10:00:00Z' };
    const stuck: RemoteSource = { fetchPage: async (table) => (table === 'routines' ? [row] : []) };
    await expect(pullChanges(b.db, stuck, { pageSize: 1 })).rejects.toThrow('did not advance');
    b.db.close();
  });
});
