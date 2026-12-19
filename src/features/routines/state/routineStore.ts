import { create } from 'zustand';

import { getDb } from '@/db/client';
import { newId } from '@/lib/id';

import { RoutineRepository } from '../data/routineRepository';
import { moveItem, reindex, routineExercisesFromSession } from '../domain/routine';
import { toggleWeekday } from '../domain/weekdays';
import type { Routine, RoutineDraft, RoutineExercise, RoutineSummary } from '../domain/types';
import { linkWithNext, unlink, type SupersetChange } from '@/features/workouts/domain/supersets';
import type { WorkoutSession } from '@/features/workouts/domain/types';

let repoPromise: Promise<RoutineRepository> | null = null;
export function getRoutineRepository(): Promise<RoutineRepository> {
  if (!repoPromise) {
    repoPromise = getDb().then((db) => new RoutineRepository(db));
    repoPromise.catch(() => {
      repoPromise = null;
    });
  }
  return repoPromise;
}

interface RoutineListState {
  routines: RoutineSummary[];
  loaded: boolean;
  error: boolean;
  refresh: () => Promise<void>;
  get: (id: string) => Promise<Routine | null>;
  save: (draft: RoutineDraft) => Promise<string | null>;
  /** Saves several new routines (e.g. a program template); returns how many were saved. */
  saveMany: (drafts: RoutineDraft[]) => Promise<number>;
  remove: (id: string) => Promise<void>;
  /** Renames a folder on all its routines ('' = take them out of it); false on a database error. */
  renameFolder: (from: string, to: string) => Promise<boolean>;
  /** Creates a routine from a finished workout; returns its id (null if nothing was completed). */
  createFromSession: (session: WorkoutSession) => Promise<string | null>;
}

export const useRoutineStore = create<RoutineListState>()((set, get) => ({
  routines: [],
  loaded: false,
  error: false,

  refresh: async () => {
    try {
      const repo = await getRoutineRepository();
      set({ routines: await repo.list(), loaded: true, error: false });
    } catch {
      set({ loaded: true, error: true });
    }
  },

  get: async (id) => (await getRoutineRepository()).get(id),

  save: async (draft) => {
    try {
      const id = await (await getRoutineRepository()).save(draft);
      await get().refresh();
      return id;
    } catch {
      set({ error: true });
      return null;
    }
  },

  saveMany: async (drafts) => {
    let saved = 0;
    try {
      const repo = await getRoutineRepository();
      for (const draft of drafts) {
        await repo.save(draft);
        saved++;
      }
    } catch {
      set({ error: true });
    }
    await get().refresh();
    return saved;
  },

  renameFolder: async (from, to) => {
    try {
      await (await getRoutineRepository()).renameFolder(from, to);
      await get().refresh();
      return true;
    } catch {
      return false;
    }
  },

  remove: async (id) => {
    await (await getRoutineRepository()).remove(id);
    await get().refresh();
  },

  createFromSession: async (session) => {
    const exercises = routineExercisesFromSession(session, newId);
    if (exercises.length === 0) return null;
    return get().save({ id: null, name: session.name, notes: '', weekdays: 0, folder: '', exercises });
  },
}));

/** Editor state, shared with the exercise picker (mode=routine). */
interface RoutineDraftState {
  draft: RoutineDraft;
  dirty: boolean;
  load: (routine: Routine | null) => void;
  /** Opens a routine prepared elsewhere (e.g. a coach proposal) unsaved for editing: id null = new routine, otherwise changes to that routine. */
  loadDraft: (draft: RoutineDraft) => void;
  setName: (name: string) => void;
  toggleWeekday: (index: number) => void;
  setFolder: (folder: string) => void;
  addExercise: (exerciseId: string) => void;
  updateExercise: (id: string, patch: Partial<Omit<RoutineExercise, 'id' | 'position'>>) => void;
  removeExercise: (id: string) => void;
  moveExercise: (id: string, direction: -1 | 1) => void;
  linkWithNext: (id: string) => void;
  unlinkSuperset: (id: string) => void;
  markSaved: () => void;
}

const EMPTY: RoutineDraft = { id: null, name: '', notes: '', weekdays: 0, folder: '', exercises: [] };

export const useRoutineDraftStore = create<RoutineDraftState>()((set) => ({
  draft: EMPTY,
  dirty: false,
  load: (routine) =>
    set({
      draft: routine ? { id: routine.id, name: routine.name, notes: routine.notes, weekdays: routine.weekdays, folder: routine.folder, exercises: routine.exercises } : EMPTY,
      dirty: false,
    }),
  loadDraft: (draft) => set({ draft: { ...draft }, dirty: true }),
  setName: (name) => set((s) => ({ draft: { ...s.draft, name }, dirty: true })),
  setFolder: (folder) => set((s) => ({ draft: { ...s.draft, folder }, dirty: true })),
  toggleWeekday: (index) => set((s) => ({ draft: { ...s.draft, weekdays: toggleWeekday(s.draft.weekdays, index) }, dirty: true })),
  addExercise: (exerciseId) =>
    set((s) => ({
      dirty: true,
      draft: {
        ...s.draft,
        exercises: [
          ...s.draft.exercises,
          { id: newId(), exerciseId, position: s.draft.exercises.length, targetSets: 3, repMin: 8, repMax: 12, restSeconds: null, notes: '', supersetId: null },
        ],
      },
    })),
  updateExercise: (id, patch) =>
    set((s) => ({ dirty: true, draft: { ...s.draft, exercises: s.draft.exercises.map((e) => (e.id === id ? { ...e, ...patch } : e)) } })),
  removeExercise: (id) =>
    set((s) => ({ dirty: true, draft: { ...s.draft, exercises: reindex(s.draft.exercises.filter((e) => e.id !== id)) } })),
  moveExercise: (id, direction) =>
    set((s) => {
      const index = s.draft.exercises.findIndex((e) => e.id === id);
      return { dirty: true, draft: { ...s.draft, exercises: reindex(moveItem(s.draft.exercises, index, direction)) } };
    }),
  linkWithNext: (id) => set((s) => applySupersetChanges(s.draft, linkWithNext(s.draft.exercises, id, newId))),
  unlinkSuperset: (id) => set((s) => applySupersetChanges(s.draft, unlink(s.draft.exercises, id, newId))),
  markSaved: () => set({ dirty: false }),
}));

function applySupersetChanges(draft: RoutineDraft, changes: SupersetChange[]): Partial<RoutineDraftState> {
  if (changes.length === 0) return {};
  const byId = new Map(changes.map((c) => [c.id, c.supersetId]));
  return {
    dirty: true,
    draft: { ...draft, exercises: draft.exercises.map((e) => (byId.has(e.id) ? { ...e, supersetId: byId.get(e.id) ?? null } : e)) },
  };
}
