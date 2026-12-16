import { create } from 'zustand';

import { newId } from '@/lib/id';

import type { SetPatch, WorkoutRepository } from '../data/workoutRepository';
import { linkWithNext, unlink } from '../domain/supersets';
import type { WorkoutSession } from '../domain/types';
import { enqueueWorkoutWrite, getWorkoutRepository, useWorkoutStore } from './workoutStore';

/**
 * Editing a finished workout. Writes share the active workout's queue so they
 * reach SQLite in order; after each write the session is re-read and the
 * history refreshed, which also recomputes derived stats and records.
 */
interface SessionEditState {
  session: WorkoutSession | null;
  loading: boolean;
  error: string | null;

  load: (id: string) => Promise<void>;
  rename: (name: string) => Promise<void>;
  setNotes: (notes: string) => Promise<void>;
  /** Moves the workout in time; false if it could not be saved. */
  setTimes: (startedAt: string, endedAt: string | null) => Promise<boolean>;
  addExercise: (exerciseId: string) => Promise<void>;
  removeExercise: (workoutExerciseId: string) => Promise<void>;
  moveExercise: (workoutExerciseId: string, direction: -1 | 1) => Promise<void>;
  linkWithNext: (workoutExerciseId: string) => Promise<void>;
  unlinkSuperset: (workoutExerciseId: string) => Promise<void>;
  setExerciseNotes: (workoutExerciseId: string, notes: string) => Promise<void>;
  addSet: (workoutExerciseId: string) => Promise<void>;
  updateSet: (setId: string, patch: SetPatch) => Promise<void>;
  removeSet: (setId: string) => Promise<void>;
  remove: () => Promise<boolean>;
}

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export const useSessionEditStore = create<SessionEditState>()((set, get) => {
  async function reload(id: string): Promise<void> {
    const repo = await getWorkoutRepository();
    const session = await repo.getSession(id);
    // Only finished workouts are edited here; the active one has its own screen.
    set({ session: session && session.status === 'completed' ? session : null });
  }

  function mutate(task: (repo: WorkoutRepository, session: WorkoutSession) => Promise<void>): Promise<void> {
    return enqueueWorkoutWrite(async () => {
      const session = get().session;
      if (!session) return;
      try {
        const repo = await getWorkoutRepository();
        await task(repo, session);
        await reload(session.id);
        await useWorkoutStore.getState().refreshHistory();
      } catch (e) {
        set({ error: errorMessage(e) });
      }
    });
  }

  return {
    session: null,
    loading: false,
    error: null,

    load: async (id) => {
      set({ loading: true, error: null, session: get().session?.id === id ? get().session : null });
      try {
        await enqueueWorkoutWrite(() => reload(id));
      } catch (e) {
        set({ error: errorMessage(e) });
      } finally {
        set({ loading: false });
      }
    },

    rename: (name) =>
      mutate(async (repo, s) => {
        const clean = name.trim();
        if (clean) await repo.renameSession(s.id, clean);
      }),
    setNotes: (notes) => mutate((repo, s) => repo.setSessionNotes(s.id, notes)),
    setTimes: async (startedAt, endedAt) => {
      let saved = false;
      await mutate(async (repo, s) => {
        saved = await repo.setSessionTimes(s.id, startedAt, endedAt);
      });
      return saved;
    },
    addExercise: (exerciseId) =>
      mutate(async (repo, s) => {
        const wexId = await repo.addExercise(s.id, exerciseId);
        await repo.addSet(wexId);
      }),
    removeExercise: (id) => mutate((repo) => repo.removeExercise(id)),
    moveExercise: (id, direction) => mutate((repo) => repo.moveExercise(id, direction)),
    linkWithNext: (id) => mutate((repo, s) => repo.setSupersets(linkWithNext(s.exercises, id, newId))),
    unlinkSuperset: (id) => mutate((repo, s) => repo.setSupersets(unlink(s.exercises, id, newId))),
    setExerciseNotes: (id, notes) => mutate((repo) => repo.setExerciseNotes(id, notes)),
    addSet: (id) => mutate(async (repo) => void (await repo.addSet(id))),
    updateSet: (setId, patch) => mutate((repo) => repo.updateSet(setId, patch)),
    removeSet: (setId) => mutate((repo) => repo.removeSet(setId)),

    remove: () =>
      enqueueWorkoutWrite(async () => {
        const session = get().session;
        if (!session) return false;
        try {
          const repo = await getWorkoutRepository();
          const ok = await repo.deleteCompletedSession(session.id);
          if (ok) set({ session: null });
          await useWorkoutStore.getState().refreshHistory();
          return ok;
        } catch (e) {
          set({ error: errorMessage(e) });
          return false;
        }
      }),
  };
});
