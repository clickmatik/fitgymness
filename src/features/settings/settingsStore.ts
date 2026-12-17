import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { syncKvStorage } from '@/lib/kvStorage';

import type { EffortScale } from '@/features/workouts/domain/effort';
import type { LengthUnit, WeightUnit } from '@/lib/units';

export type ThemePreference = 'system' | 'light' | 'dark';
export type LanguagePreference = 'system' | 'es' | 'en';

export interface SettingsState {
  displayName: string;
  themePreference: ThemePreference;
  language: LanguagePreference;
  weightUnit: WeightUnit;
  /** Unit for body measurements (stored in cm). */
  lengthUnit: LengthUnit;
  hapticsEnabled: boolean;
  /** Calorie-free and weight-free mode (FITGYMNESS_MASTER §5.1). */
  wellbeingMode: boolean;
  defaultRestSeconds: number;
  /** Per-set effort input shown on completed sets. */
  effortScale: EffortScale;
  /** Local notification when a rest period ends (app in background). */
  restAlertsEnabled: boolean;
  setDisplayName: (name: string) => void;
  setThemePreference: (value: ThemePreference) => void;
  setLanguage: (value: LanguagePreference) => void;
  setWeightUnit: (value: WeightUnit) => void;
  setLengthUnit: (value: LengthUnit) => void;
  setHapticsEnabled: (value: boolean) => void;
  setWellbeingMode: (value: boolean) => void;
  setDefaultRestSeconds: (value: number) => void;
  setEffortScale: (value: EffortScale) => void;
  setRestAlertsEnabled: (value: boolean) => void;
}

/** Local device preferences. Will sync to the user profile once auth exists (Phase 1). */
export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      displayName: '',
      themePreference: 'system',
      language: 'system',
      weightUnit: 'kg',
      lengthUnit: 'cm',
      hapticsEnabled: true,
      wellbeingMode: false,
      defaultRestSeconds: 120,
      effortScale: 'rir',
      restAlertsEnabled: true,
      setDisplayName: (displayName) => set({ displayName: displayName.slice(0, 40) }),
      setThemePreference: (themePreference) => set({ themePreference }),
      setLanguage: (language) => set({ language }),
      setWeightUnit: (weightUnit) => set({ weightUnit }),
      setLengthUnit: (lengthUnit) => set({ lengthUnit }),
      setHapticsEnabled: (hapticsEnabled) => set({ hapticsEnabled }),
      setWellbeingMode: (wellbeingMode) => set({ wellbeingMode }),
      setDefaultRestSeconds: (defaultRestSeconds) =>
        set({ defaultRestSeconds: Math.min(600, Math.max(15, Math.round(defaultRestSeconds))) }),
      setEffortScale: (effortScale) => set({ effortScale }),
      setRestAlertsEnabled: (restAlertsEnabled) => set({ restAlertsEnabled }),
    }),
    {
      name: 'fitgymness.settings',
      version: 1,
      storage: createJSONStorage(() => syncKvStorage),
    },
  ),
);
