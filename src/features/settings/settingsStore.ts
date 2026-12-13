import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { syncKvStorage } from '@/lib/kvStorage';

import type { WeightUnit } from '@/lib/units';

export type ThemePreference = 'system' | 'light' | 'dark';
export type LanguagePreference = 'system' | 'es' | 'en';

export interface SettingsState {
  displayName: string;
  themePreference: ThemePreference;
  language: LanguagePreference;
  weightUnit: WeightUnit;
  hapticsEnabled: boolean;
  /** Calorie-free and weight-free mode (FITGYMNESS_MASTER §5.1). */
  wellbeingMode: boolean;
  defaultRestSeconds: number;
  setDisplayName: (name: string) => void;
  setThemePreference: (value: ThemePreference) => void;
  setLanguage: (value: LanguagePreference) => void;
  setWeightUnit: (value: WeightUnit) => void;
  setHapticsEnabled: (value: boolean) => void;
  setWellbeingMode: (value: boolean) => void;
  setDefaultRestSeconds: (value: number) => void;
}

/** Local device preferences. Will sync to the user profile once auth exists (Phase 1). */
export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      displayName: '',
      themePreference: 'system',
      language: 'system',
      weightUnit: 'kg',
      hapticsEnabled: true,
      wellbeingMode: false,
      defaultRestSeconds: 90,
      setDisplayName: (displayName) => set({ displayName: displayName.slice(0, 40) }),
      setThemePreference: (themePreference) => set({ themePreference }),
      setLanguage: (language) => set({ language }),
      setWeightUnit: (weightUnit) => set({ weightUnit }),
      setHapticsEnabled: (hapticsEnabled) => set({ hapticsEnabled }),
      setWellbeingMode: (wellbeingMode) => set({ wellbeingMode }),
      setDefaultRestSeconds: (defaultRestSeconds) =>
        set({ defaultRestSeconds: Math.min(600, Math.max(15, Math.round(defaultRestSeconds))) }),
    }),
    {
      name: 'fitgymness.settings',
      version: 1,
      storage: createJSONStorage(() => syncKvStorage),
    },
  ),
);
