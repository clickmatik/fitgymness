import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { syncKvStorage } from '@/lib/kvStorage';

import { EMPTY_PREFERENCES, withPreferenceDefaults, type TrainingPreferences } from '../domain/profile';

interface ProfileState {
  birthDate: string | null;
  preferences: TrainingPreferences;
  onboardingCompletedAt: string | null;
  /** Consent to store training data in the cloud (GDPR: health-adjacent data). */
  cloudConsentAt: string | null;
  /** Set whenever profile fields change; cleared after a successful upload. */
  profileDirtyAt: string | null;
  /** Server `updated_at` of the profile this device last applied or uploaded. */
  profileRemoteAt: string | null;
  completeOnboarding: (input: { birthDate: string; preferences: TrainingPreferences }) => void;
  updatePreferences: (patch: Partial<TrainingPreferences>) => void;
  setCloudConsent: (granted: boolean) => void;
  markProfileDirty: () => void;
  clearProfileDirty: (ifDirtyAt: string) => void;
  setProfileRemoteAt: (at: string) => void;
  /** Applies the server profile without marking it as a local edit. */
  applyRemote: (input: { birthDate: string | null; preferences: TrainingPreferences | null; onboardingCompletedAt: string | null; remoteAt: string }) => void;
}

/** On-device profile (local-first). Synced to Supabase `profiles` / `training_preferences` when signed in. */
export const useProfileStore = create<ProfileState>()(
  persist(
    (set, get) => ({
      birthDate: null,
      preferences: EMPTY_PREFERENCES,
      onboardingCompletedAt: null,
      cloudConsentAt: null,
      profileDirtyAt: null,
      profileRemoteAt: null,
      completeOnboarding: ({ birthDate, preferences }) => {
        const now = new Date().toISOString();
        set({ birthDate, preferences, onboardingCompletedAt: now, profileDirtyAt: now });
      },
      updatePreferences: (patch) =>
        set({ preferences: { ...get().preferences, ...patch }, profileDirtyAt: new Date().toISOString() }),
      setCloudConsent: (granted) => set({ cloudConsentAt: granted ? new Date().toISOString() : null }),
      markProfileDirty: () => set({ profileDirtyAt: new Date().toISOString() }),
      clearProfileDirty: (ifDirtyAt) => {
        if (get().profileDirtyAt === ifDirtyAt) set({ profileDirtyAt: null });
      },
      setProfileRemoteAt: (profileRemoteAt) => set({ profileRemoteAt }),
      applyRemote: ({ birthDate, preferences, onboardingCompletedAt, remoteAt }) =>
        set((s) => ({
          birthDate: birthDate ?? s.birthDate,
          preferences: preferences ?? s.preferences,
          onboardingCompletedAt: s.onboardingCompletedAt ?? onboardingCompletedAt,
          profileRemoteAt: remoteAt,
        })),
    }),
    {
      name: 'fitgymness.profile',
      version: 6,
      storage: createJSONStorage(() => syncKvStorage),
      // v2: preferences.equipment added. v3: preferences.avoidedExercises added. v4: diet + allergens. v5: "your day" fields. v6: water goal.
      migrate: (persisted) => {
        const state = (persisted ?? {}) as Partial<ProfileState>;
        return { ...state, preferences: withPreferenceDefaults(state.preferences) } as ProfileState;
      },
    },
  ),
);
