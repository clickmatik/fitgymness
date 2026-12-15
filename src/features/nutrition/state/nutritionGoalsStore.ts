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
}

export const EMPTY_INPUTS: CalculatorInputs = { sex: null, heightCm: null, weightKg: null, activity: null, goal: 'maintain', pace: 'gentle' };

/**
 * Calculator inputs and daily targets. Health data: kept ON THIS DEVICE ONLY
 * (not synced) until a server table with explicit consent exists.
 */
export const useNutritionGoalsStore = create<NutritionGoalsState>()(
  persist(
    (set) => ({
      inputs: EMPTY_INPUTS,
      screening: null,
      targets: null,
      setInputs: (patch) => set((s) => ({ inputs: { ...s.inputs, ...patch } })),
      // A referral also removes any targets computed before.
      setScreening: (screening) => set(screening === 'referred' ? { screening, targets: null } : { screening }),
      setTargets: (t) => set({ targets: { ...t, setAt: new Date().toISOString() } }),
      clearAll: () => set({ inputs: EMPTY_INPUTS, screening: null, targets: null }),
    }),
    { name: 'fitgymness.nutrition-goals', version: 1, storage: createJSONStorage(() => syncKvStorage) },
  ),
);
