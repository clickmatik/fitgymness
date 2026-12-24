import { create } from 'zustand';

import { getDb } from '@/db/client';
import { getExercise } from '@/features/exercises/domain/catalog';
import { planSets } from '@/features/routines/domain/routine';
import type { RoutineExercise } from '@/features/routines/domain/types';
import { getRoutineRepository } from '@/features/routines/state/routineStore';

import { newId } from '@/lib/id';
import { startOfWeek } from '@/lib/time';

import { WorkoutRepository, type SessionSummaryRow, type SetPatch } from '../data/workoutRepository';
import { repeatPlan } from '../domain/repeat';
import { linkWithNext, unlink } from '../domain/supersets';
import { detectFirstMarks, detectPersonalRecords, type PersonalRecord } from '../domain/calculations';
import type { WorkoutSession, WorkoutSet } from '../domain/types';

let repoPromise: Promise<WorkoutRepository> | null = null;
export function getWorkoutRepository(): Promise<WorkoutRepository> {
  if (!repoPromise) {
    repoPromise = getDb().then((db) => new WorkoutRepository(db));
    repoPromise.catch(() => {
      repoPromise = null;
    });
  }
  return repoPromise;
}

/**
 * Serializes writes so rapid edits (typing weight/reps) reach SQLite in order.
 */
let writeQueue: Promise<unknown> = Promise.resolve();
export function enqueueWorkoutWrite<T>(task: () => Promise<T>): Promise<T> {
  const run = writeQueue.then(task, task);
  writeQueue = run.catch(() => undefined);
  return run;
}

export interface FinishedWorkout {
  sessionId: string;
  records: PersonalRecord[];
}

interface WorkoutState {
  ready: boolean;
  error: string | null;
  active: WorkoutSession | null;
  /** Previous-session sets per exercise id, for the "previous" column. */
  previous: Record<string, WorkoutSet[]>;
  /** Latest note written for each exercise in an earlier workout (null = none), keyed by exercise id. */
  previousNotes: Record<string, { notes: string; startedAt: string } | null>;
  history: SessionSummaryRow[];
  weekDates: string[];
  /** Completed workouts since this week's Monday (or 7 days ago, whichever is earlier), for the weekly plan. */
  weekSessions: { startedAt: string; routineId: string | null }[];
  lastFinished: FinishedWorkout | null;
  /** Routine targets for the active workout, keyed by exercise id (empty for free workouts). */
  targets: Record<string, RoutineExercise>;

  init: () => Promise<void>;
  refreshHistory: () => Promise<void>;
  start: (name: string) => Promise<void>;
  startFromRoutine: (routineId: string) => Promise<boolean>;
  /** "Repetir este entreno": new workout with the completed sets of a finished one (not marked as done). */
  startFromSession: (sessionId: string) => Promise<boolean>;
  addExercise: (exerciseId: string) => Promise<void>;
  removeExercise: (workoutExerciseId: string) => Promise<void>;
  /** Swaps the exercise of a row with no completed set; false when a set is already done. */
  swapExercise: (workoutExerciseId: string, exerciseId: string) => Promise<boolean>;
  /** "Tengo poco tiempo": deletes the given pending sets (completed ones are skipped) and the emptied exercises. */
  shorten: (setIds: readonly string[], workoutExerciseIds: readonly string[]) => Promise<void>;
  moveExercise: (workoutExerciseId: string, direction: -1 | 1) => Promise<void>;
  linkWithNext: (workoutExerciseId: string) => Promise<void>;
  unlinkSuperset: (workoutExerciseId: string) => Promise<void>;
  setExerciseNotes: (workoutExerciseId: string, notes: string) => Promise<void>;
  addSet: (workoutExerciseId: string) => Promise<void>;
  updateSet: (setId: string, patch: SetPatch) => Promise<void>;
  removeSet: (setId: string) => Promise<void>;
  setSessionNotes: (notes: string) => Promise<void>;
  finish: () => Promise<FinishedWorkout | null>;
  discard: () => Promise<void>;
}

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export const useWorkoutStore = create<WorkoutState>()((set, get) => {
  /** Re-reads the active session from SQLite (source of truth) after a write. */
  async function reloadActive(): Promise<void> {
    const repo = await getWorkoutRepository();
    // Stay on the workout being logged even if sync brings in another active
    // session from a different device; drop it if it was finished elsewhere.
    const currentId = get().active?.id;
    const pinned = currentId ? await repo.getSession(currentId) : null;
    const active = pinned ? (pinned.status === 'active' ? pinned : null) : await repo.getActiveSession();
    set({ active });
  }

  async function loadPrevious(exerciseIds: string[], excludeSessionId: string): Promise<void> {
    const repo = await getWorkoutRepository();
    const missing = exerciseIds.filter((id) => !(id in get().previous));
    if (missing.length === 0) return;
    const entries = await Promise.all(
      missing.map(async (id) => [id, await repo.getPreviousSets(id, excludeSessionId)] as const),
    );
    set({ previous: { ...get().previous, ...Object.fromEntries(entries) } });
  }

  async function loadPreviousNotes(exerciseIds: string[], excludeSessionId: string): Promise<void> {
    const repo = await getWorkoutRepository();
    const missing = [...new Set(exerciseIds)].filter((id) => !(id in get().previousNotes));
    if (missing.length === 0) return;
    const entries = await Promise.all(missing.map(async (id) => [id, await repo.getPreviousNote(id, excludeSessionId)] as const));
    set({ previousNotes: { ...get().previousNotes, ...Object.fromEntries(entries) } });
  }

  async function loadTargets(routineId: string | null): Promise<void> {
    if (!routineId) return set({ targets: {} });
    const routine = await (await getRoutineRepository()).get(routineId);
    const targets: Record<string, RoutineExercise> = {};
    for (const ex of routine?.exercises ?? []) if (!(ex.exerciseId in targets)) targets[ex.exerciseId] = ex;
    set({ targets });
  }

  function mutate(task: (repo: WorkoutRepository) => Promise<void>): Promise<void> {
    return enqueueWorkoutWrite(async () => {
      try {
        const repo = await getWorkoutRepository();
        await task(repo);
        await reloadActive();
      } catch (e) {
        set({ error: errorMessage(e) });
      }
    });
  }

  return {
    ready: false,
    error: null,
    active: null,
    previous: {},
    previousNotes: {},
    history: [],
    weekDates: [],
    weekSessions: [],
    lastFinished: null,
    targets: {},

    init: async () => {
      try {
        const repo = await getWorkoutRepository();
        const active = await repo.getActiveSession();
        set({ active, ready: true, error: null });
        if (active) {
          await loadPrevious(active.exercises.map((e) => e.exerciseId), active.id);
          await loadPreviousNotes(active.exercises.map((e) => e.exerciseId), active.id);
          await loadTargets(active.routineId).catch(() => undefined);
        }
        await get().refreshHistory();
      } catch (e) {
        set({ ready: true, error: errorMessage(e) });
      }
    },

    refreshHistory: async () => {
      try {
        const repo = await getWorkoutRepository();
        const now = new Date();
        const weekAgo = new Date(now.getTime() - 7 * 24 * 3600 * 1000).toISOString();
        const monday = startOfWeek(now).toISOString();
        const [history, weekSessions] = await Promise.all([
          repo.listCompletedSessions(30),
          repo.completedSessionsSince(monday < weekAgo ? monday : weekAgo),
        ]);
        set({ history, weekSessions, weekDates: weekSessions.filter((s) => s.startedAt >= weekAgo).map((s) => s.startedAt) });
      } catch (e) {
        set({ error: errorMessage(e) });
      }
    },

    start: (name) =>
      mutate(async (repo) => {
        await repo.startSession(name);
        set({ previous: {}, previousNotes: {}, lastFinished: null, targets: {} });
      }),

    startFromRoutine: (routineId) =>
      enqueueWorkoutWrite(async () => {
        try {
          if (get().active) return false;
          const routine = await (await getRoutineRepository()).get(routineId);
          if (!routine || routine.exercises.length === 0) return false;
          const repo = await getWorkoutRepository();
          const session = await repo.startSession(routine.name, routine.id);
          const previous: Record<string, WorkoutSet[]> = {};
          for (const target of routine.exercises) {
            const tracking = getExercise(target.exerciseId)?.tracking ?? 'weight_reps';
            previous[target.exerciseId] ??= await repo.getPreviousSets(target.exerciseId, session.id);
            const wexId = await repo.addExercise(session.id, target.exerciseId, target.supersetId ?? null);
            for (const planned of planSets(target, previous[target.exerciseId] ?? [], tracking)) {
              await repo.addSet(wexId, planned);
            }
          }
          set({ previous, previousNotes: {}, lastFinished: null });
          await loadPreviousNotes(routine.exercises.map((e) => e.exerciseId), session.id);
          await loadTargets(routine.id);
          await reloadActive();
          return true;
        } catch (e) {
          set({ error: errorMessage(e) });
          return false;
        }
      }),

    startFromSession: (sessionId) =>
      enqueueWorkoutWrite(async () => {
        try {
          if (get().active) return false;
          const repo = await getWorkoutRepository();
          const source = await repo.getSession(sessionId);
          if (!source || source.status !== 'completed') return false;
          const plan = repeatPlan(source);
          if (plan.length === 0) return false;
          const session = await repo.startSession(source.name, source.routineId);
          for (const item of plan) {
            const wexId = await repo.addExercise(session.id, item.exerciseId, item.supersetId);
            for (const s of item.sets) await repo.addSet(wexId, s);
          }
          set({ previous: {}, previousNotes: {}, lastFinished: null });
          await loadPrevious(plan.map((e) => e.exerciseId), session.id);
          await loadPreviousNotes(plan.map((e) => e.exerciseId), session.id);
          await loadTargets(source.routineId);
          await reloadActive();
          return true;
        } catch (e) {
          set({ error: errorMessage(e) });
          return false;
        }
      }),

    addExercise: async (exerciseId) => {
      await mutate(async (repo) => {
        const active = get().active ?? (await repo.getActiveSession());
        if (!active) return;
        const wexId = await repo.addExercise(active.id, exerciseId);
        // Start with one set pre-filled from last time to make logging one tap away.
        const prev = await repo.getPreviousSets(exerciseId, active.id);
        const first = prev.find((s) => s.setType !== 'warmup') ?? prev[0];
        await repo.addSet(wexId, first ? { weightKg: first.weightKg, reps: first.reps, durationSeconds: first.durationSeconds, distanceMeters: first.distanceMeters, side: first.side } : {});
      });
      const active = get().active;
      if (active) {
        await loadPrevious([exerciseId], active.id);
        await loadPreviousNotes([exerciseId], active.id);
      }
    },

    removeExercise: (id) => mutate((repo) => repo.removeExercise(id)),
    shorten: (setIds, exerciseIds) =>
      mutate(async (repo) => {
        const active = get().active ?? (await repo.getActiveSession());
        if (!active) return;
        // Re-check against the current state: a set completed meanwhile is kept, and so is its exercise.
        const pending = new Set(active.exercises.flatMap((e) => e.sets.filter((s) => !s.completed).map((s) => s.id)));
        for (const id of setIds) if (pending.has(id)) await repo.removeSet(id);
        const ids = new Set(setIds);
        for (const e of active.exercises) {
          if (exerciseIds.includes(e.id) && e.sets.every((s) => !s.completed && ids.has(s.id))) await repo.removeExercise(e.id);
        }
      }),
    swapExercise: async (id, exerciseId) => {
      let swapped = false;
      await mutate(async (repo) => {
        const active = get().active ?? (await repo.getActiveSession());
        if (!active) return;
        swapped = await repo.replaceExercise(id, exerciseId);
        if (!swapped) return;
        // One set pre-filled from last time with the new exercise, as when adding one.
        const prev = await repo.getPreviousSets(exerciseId, active.id);
        const first = prev.find((s) => s.setType !== 'warmup') ?? prev[0];
        await repo.addSet(id, first ? { weightKg: first.weightKg, reps: first.reps, durationSeconds: first.durationSeconds, distanceMeters: first.distanceMeters, side: first.side } : {});
      });
      const active = get().active;
      if (swapped && active) {
        await loadPrevious([exerciseId], active.id);
        await loadPreviousNotes([exerciseId], active.id);
      }
      return swapped;
    },
    moveExercise: (id, direction) => mutate((repo) => repo.moveExercise(id, direction)),
    linkWithNext: (id) =>
      mutate(async (repo) => {
        const exercises = get().active?.exercises ?? [];
        await repo.setSupersets(linkWithNext(exercises, id, newId));
      }),
    unlinkSuperset: (id) =>
      mutate(async (repo) => {
        const exercises = get().active?.exercises ?? [];
        await repo.setSupersets(unlink(exercises, id, newId));
      }),
    setExerciseNotes: (id, notes) => mutate((repo) => repo.setExerciseNotes(id, notes)),
    addSet: (id) => mutate(async (repo) => void (await repo.addSet(id))),
    updateSet: (setId, patch) => mutate((repo) => repo.updateSet(setId, patch)),
    removeSet: (setId) => mutate((repo) => repo.removeSet(setId)),
    setSessionNotes: (notes) =>
      mutate(async (repo) => {
        const active = get().active;
        if (active) await repo.setSessionNotes(active.id, notes);
      }),

    finish: () =>
      enqueueWorkoutWrite(async () => {
        const active = get().active;
        if (!active) return null;
        try {
          const repo = await getWorkoutRepository();
          // Records are computed against history BEFORE this session is marked completed.
          const records: PersonalRecord[] = [];
          for (const ex of active.exercises) {
            const meta = getExercise(ex.exerciseId);
            if (!meta) continue;
            const history = await repo.getExerciseHistory(ex.exerciseId, active.id);
            records.push(...detectPersonalRecords(ex.exerciseId, meta.tracking, ex.sets, history));
            records.push(...detectFirstMarks(ex.exerciseId, meta.tracking, ex.sets, history));
          }
          await repo.finishSession(active.id);
          const result: FinishedWorkout = { sessionId: active.id, records };
          set({ active: null, previous: {}, previousNotes: {}, targets: {}, lastFinished: result });
          await get().refreshHistory();
          return result;
        } catch (e) {
          set({ error: errorMessage(e) });
          return null;
        }
      }),

    discard: () =>
      enqueueWorkoutWrite(async () => {
        const active = get().active;
        if (!active) return;
        try {
          const repo = await getWorkoutRepository();
          await repo.discardSession(active.id);
          set({ active: null, previous: {}, previousNotes: {}, targets: {} });
        } catch (e) {
          set({ error: errorMessage(e) });
        }
      }),
  };
});
