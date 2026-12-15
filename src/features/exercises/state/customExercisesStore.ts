import { useCallback } from 'react';
import { create } from 'zustand';

import { getDb } from '@/db/client';

import { CustomExercisesRepository } from '../data/customExercisesRepository';
import { getExercise, setCustomExercises } from '../domain/catalog';
import { customExerciseId, toExercise, validateCustomExercise, type CustomExerciseErrors, type CustomExerciseForm, type CustomExerciseRecord } from '../domain/customExercises';
import type { Exercise } from '../domain/types';

let repoPromise: Promise<CustomExercisesRepository> | null = null;
function getRepository(): Promise<CustomExercisesRepository> {
  if (!repoPromise) {
    repoPromise = getDb().then((db) => new CustomExercisesRepository(db));
    repoPromise.catch(() => {
      repoPromise = null;
    });
  }
  return repoPromise;
}

export type SaveCustomResult = { ok: true; exerciseId: string } | { ok: false; errors: CustomExerciseErrors } | { ok: false; dbError: true };

interface CustomExercisesState {
  records: CustomExerciseRecord[];
  /** Bumped whenever the catalog registry changes, so screens that resolve names re-render. */
  version: number;
  loaded: boolean;
  error: boolean;
  refresh: () => Promise<void>;
  /** Creates (rowId null) or edits a custom exercise. The tracking type of an existing one never changes. */
  save: (rowId: string | null, form: CustomExerciseForm) => Promise<SaveCustomResult>;
  remove: (rowId: string) => Promise<boolean>;
}

export const useCustomExercisesStore = create<CustomExercisesState>()((set, get) => ({
  records: [],
  version: 0,
  loaded: false,
  error: false,

  refresh: async () => {
    try {
      const repo = await getRepository();
      const records = await repo.listAll();
      setCustomExercises(records.map(toExercise));
      set({ records, version: get().version + 1, loaded: true, error: false });
    } catch {
      set({ loaded: true, error: true });
    }
  },

  save: async (rowId, form) => {
    const existing = rowId ? get().records.find((r) => r.id === rowId) : undefined;
    // Editing keeps the stored tracking type whatever the form says.
    const checked = validateCustomExercise(existing ? { ...form, tracking: existing.tracking } : form, get().records, rowId);
    if (!checked.ok) return checked;
    try {
      const repo = await getRepository();
      let id = rowId;
      if (id) await repo.update(id, checked.value);
      else id = await repo.add(checked.value);
      await get().refresh();
      return { ok: true, exerciseId: customExerciseId(id) };
    } catch {
      return { ok: false, dbError: true };
    }
  },

  remove: async (rowId) => {
    try {
      const repo = await getRepository();
      await repo.remove(rowId);
      await get().refresh();
      return true;
    } catch {
      return false;
    }
  },
}));

/** Row id of a custom exercise from its exercise id, if it is the user's. */
export function customRowIdFor(exerciseId: string): string | null {
  return useCustomExercisesStore.getState().records.find((r) => customExerciseId(r.id) === exerciseId)?.id ?? null;
}

/**
 * Exercise lookup for screens: resolves catalog and custom exercises and re-renders
 * the caller when the user's exercises load or change.
 */
export function useExerciseLookup(): (id: string) => Exercise | undefined {
  const version = useCustomExercisesStore((s) => s.version);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the cache key for the registry
  return useCallback((id: string) => getExercise(id), [version]);
}
