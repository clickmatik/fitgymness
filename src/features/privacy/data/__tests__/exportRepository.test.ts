/**
 * @jest-environment node
 */
import { migrate } from '@/db/migrations';
import { DiaryRepository } from '@/features/nutrition/data/diaryRepository';
import { createTestDb } from '@/test/nodeSqlite';

import { ExportRepository } from '../exportRepository';

const T = '2026-12-15T10:00:00.000Z';

describe('ExportRepository', () => {
  it('reads every table and leaves out soft-deleted rows', async () => {
    const db = createTestDb();
    await migrate(db);
    const ins = (sql: string, params: (string | number | null)[]) => db.runAsync(sql, params);
    await ins(`INSERT INTO workout_sessions (id, name, status, started_at, created_at, updated_at) VALUES (?, ?, 'completed', ?, ?, ?)`, ['s1', 'A', T, T, T]);
    await ins(`INSERT INTO workout_sessions (id, name, status, started_at, created_at, updated_at, deleted_at) VALUES (?, ?, 'completed', ?, ?, ?, ?)`, ['s2', 'B', T, T, T, T]);
    await ins(`INSERT INTO workout_exercises (id, session_id, exercise_id, position, created_at, updated_at) VALUES ('we1', 's1', 'push_up', 0, ?, ?)`, [T, T]);
    await ins(
      `INSERT INTO workout_sets (id, workout_exercise_id, position, set_type, weight_kg, reps, completed, created_at, updated_at) VALUES ('x1', 'we1', 0, 'working', 20.5, 8, 1, ?, ?)`,
      [T, T],
    );
    await ins(
      `INSERT INTO workout_sets (id, workout_exercise_id, position, set_type, reps, created_at, updated_at, deleted_at) VALUES ('x2', 'we1', 1, 'working', 8, ?, ?, ?)`,
      [T, T, T],
    );
    await ins(`INSERT INTO routines (id, name, created_at, updated_at) VALUES ('r1', 'R', ?, ?)`, [T, T]);
    await ins(`INSERT INTO routine_exercises (id, routine_id, exercise_id, position, target_sets, created_at, updated_at) VALUES ('re1', 'r1', 'push_up', 0, 3, ?, ?)`, [T, T]);
    let n = 0;
    const diary = new DiaryRepository(db, { newId: () => `d-${++n}`, nowIso: () => T });
    const keep = await diary.add('2026-12-15', { name: 'Avena', meal: 'breakfast', amountG: 60, kcal: 233, proteinG: 8, carbsG: 36, fatG: 4 });
    const gone = await diary.add('2026-12-15', { name: 'Pan', meal: 'breakfast', amountG: null, kcal: null, proteinG: null, carbsG: null, fatG: null });
    await diary.remove(gone);

    const rows = await new ExportRepository(db).readAll();
    expect(rows.sessions.map((s) => s.id)).toEqual(['s1']);
    expect(rows.workoutExercises.map((e) => e.id)).toEqual(['we1']);
    expect(rows.sets).toEqual([
      expect.objectContaining({ id: 'x1', weight_kg: 20.5, reps: 8, completed: 1, rir: null }),
    ]);
    expect(rows.routines.map((r) => r.id)).toEqual(['r1']);
    expect(rows.routineExercises).toEqual([expect.objectContaining({ id: 're1', target_sets: 3, rep_min: null })]);
    expect(rows.diary.map((d) => d.id)).toEqual([keep]);
    expect(rows.diary[0]).toMatchObject({ name: 'Avena', kcal: 233, amount_g: 60 });
    expect(Object.keys(rows.diary[0] ?? {})).not.toContain('sync_status');
  });
});
