import { create } from 'zustand';

import { getDb } from '@/db/client';

import { MealPlanRepository, PlanSlotFullError } from '../data/mealPlanRepository';
import { addDays } from '../domain/dates';
import { repeatPreviousWeek, type PlanDraft, type PlanItem } from '../domain/mealPlan';

let repoPromise: Promise<MealPlanRepository> | null = null;
function getMealPlanRepository(): Promise<MealPlanRepository> {
  if (!repoPromise) {
    repoPromise = getDb().then((db) => new MealPlanRepository(db));
    repoPromise.catch(() => {
      repoPromise = null;
    });
  }
  return repoPromise;
}

export type PlanWriteResult = { ok: true } | { ok: false; reason: 'slotFull' | 'error' };

interface MealPlanState {
  /** Monday of the week loaded in `items`. */
  week: string | null;
  items: PlanItem[];
  loaded: boolean;
  error: boolean;
  load: (week: string) => Promise<void>;
  get: (id: string) => Promise<PlanItem | null>;
  add: (draft: PlanDraft) => Promise<PlanWriteResult>;
  update: (id: string, draft: PlanDraft) => Promise<PlanWriteResult>;
  remove: (id: string) => Promise<boolean>;
  /** Copies last week into `week`; returns how many items were added (null on failure). */
  repeatPrevious: (week: string) => Promise<number | null>;
}

const failure = (e: unknown): PlanWriteResult => ({ ok: false, reason: e instanceof PlanSlotFullError ? 'slotFull' : 'error' });

export const useMealPlanStore = create<MealPlanState>()((set, get) => {
  const reload = async () => {
    const week = get().week;
    if (week) await get().load(week);
  };
  return {
    week: null,
    items: [],
    loaded: false,
    error: false,
    load: async (week) => {
      set((s) => (s.week === week ? {} : { week, items: [], loaded: false }));
      try {
        const items = await (await getMealPlanRepository()).list(week, addDays(week, 6));
        // Ignore a stale answer if the user moved to another week meanwhile.
        if (get().week === week) set({ items, loaded: true, error: false });
      } catch {
        if (get().week === week) set({ loaded: true, error: true });
      }
    },
    get: async (id) => {
      try {
        return await (await getMealPlanRepository()).get(id);
      } catch {
        return null;
      }
    },
    add: async (draft) => {
      try {
        await (await getMealPlanRepository()).add([draft]);
        await reload();
        return { ok: true };
      } catch (e) {
        return failure(e);
      }
    },
    update: async (id, draft) => {
      try {
        await (await getMealPlanRepository()).update(id, draft);
        await reload();
        return { ok: true };
      } catch (e) {
        return failure(e);
      }
    },
    remove: async (id) => {
      try {
        await (await getMealPlanRepository()).remove(id);
        await reload();
        return true;
      } catch {
        return false;
      }
    },
    repeatPrevious: async (week) => {
      try {
        const repo = await getMealPlanRepository();
        const [previous, current] = await Promise.all([repo.list(addDays(week, -7), addDays(week, -1)), repo.list(week, addDays(week, 6))]);
        const drafts = repeatPreviousWeek(previous, current, week);
        if (drafts.length) await repo.add(drafts);
        await reload();
        return drafts.length;
      } catch {
        return null;
      }
    },
  };
});
