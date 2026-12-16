import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { syncKvStorage } from '@/lib/kvStorage';

import type { ActivityLevel, BiologicalSex, CalculatorResult, GoalPace, WeightGoal } from '../domain/calculator';

export interface CalculatorInputs {
  sex: BiologicalSex | null;
  heightCm: number | null;
  /** Canonical kilograms. */
  weightKg: number | null;
  activity: ActivityLevel | null;
  goal: WeightGoal;
  pace: GoalPace;
}

export interface NutritionTargets {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  /** How the numbers were produced; 'manual' once the user edits them. */
  method: CalculatorResult['method'] | 'manual';
  setAt: string;
}

/**
 * Only the outcome of the safety screening is kept, never which answer was "yes".
 * 'referred' = no automated targets; the user is pointed to a professional.
 */
export type ScreeningResult = 'clear' | 'referred';

interface NutritionGoalsState {
  inputs: CalculatorInputs;
  screening: ScreeningResult | null;
  targets: NutritionTargets | null;
  setInputs: (patch: Partial<CalculatorInputs>) => void;
  setScreening: (result: ScreeningResult | null) => void;
  setTargets: (targets: Omit<NutritionTargets, 'setAt'>) => void;
  clearAll: () => void;
  /** Last local change (used to decide which copy is newer when sync is turned on). */
  editedAt: string | null;
  /** Unsynced local change; cleared after a successful upload. */
  dirtyAt: string | null;
  /** Server `updated_at` this device last applied or uploaded. */
  remoteAt: string | null;
  /** Explicit consent to sync these body measurements ('body_metrics_sync'); null = device only. */
  syncConsentAt: string | null;
  setSyncConsent: (granted: boolean) => void;
  clearDirty: (ifDirtyAt: string) => void;
  setRemoteAt: (at: string | null) => void;
  /** Applies the server copy without counting it as a local edit. */
  applyRemote: (snapshot: { inputs: CalculatorInputs; screening: ScreeningResult | null; targets: NutritionTargets | null }, remoteAt: string) => void;
}

export const EMPTY_INPUTS: CalculatorInputs = { sex: null, heightCm: null, weightKg: null, activity: null, goal: 'maintain', pace: 'gentle' };

/**
 * Calculator inputs and daily targets. Health data: kept on this device unless the user
 * gives the separate 'body_metrics_sync' consent (then synced to `nutrition_goals`).
 */
export const useNutritionGoalsStore = create<NutritionGoalsState>()(
  persist(
    (set, get) => {
      const edited = () => {
        const now = new Date().toISOString();
        return { editedAt: now, dirtyAt: now };
      };
      return {
        inputs: EMPTY_INPUTS,
        screening: null,
        targets: null,
        editedAt: null,
        dirtyAt: null,
        remoteAt: null,
        syncConsentAt: null,
        setInputs: (patch) => set((s) => ({ inputs: { ...s.inputs, ...patch }, ...edited() })),
        // A referral also removes any targets computed before.
        setScreening: (screening) => set(screening === 'referred' ? { screening, targets: null, ...edited() } : { screening, ...edited() }),
        setTargets: (t) => set({ targets: { ...t, setAt: new Date().toISOString() }, ...edited() }),
        clearAll: () => set({ inputs: EMPTY_INPUTS, screening: null, targets: null, ...edited() }),
        // Turning sync on uploads local data only if it was edited (dirty since its last edit);
        // an untouched device therefore receives the server copy instead of overwriting it.
        setSyncConsent: (granted) =>
          set(granted ? { syncConsentAt: new Date().toISOString(), dirtyAt: get().editedAt, remoteAt: null } : { syncConsentAt: null, remoteAt: null }),
        clearDirty: (ifDirtyAt) => {
          if (get().dirtyAt === ifDirtyAt) set({ dirtyAt: null });
        },
        setRemoteAt: (remoteAt) => set({ remoteAt }),
        applyRemote: (snapshot, remoteAt) => set({ ...snapshot, editedAt: remoteAt, remoteAt }),
      };
    },
    {
      name: 'fitgymness.nutrition-goals',
      version: 2,
      storage: createJSONStorage(() => syncKvStorage),
      // v2: sync bookkeeping. Existing data counts as edited "now" so turning sync on uploads it.
      migrate: (persisted, version) => {
        const state = (persisted ?? {}) as Partial<NutritionGoalsState>;
        if (version >= 2) return state as NutritionGoalsState;
        const hasData = !!(state.targets || state.screening || state.inputs?.sex || state.inputs?.heightCm || state.inputs?.weightKg || state.inputs?.activity);
        return { ...state, editedAt: hasData ? new Date().toISOString() : null, dirtyAt: null, remoteAt: null, syncConsentAt: null } as NutritionGoalsState;
      },
    },
  ),
);
