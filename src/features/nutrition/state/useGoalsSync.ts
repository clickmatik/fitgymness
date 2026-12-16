import { useState } from 'react';

import { useAuthStore } from '@/features/auth/state/authStore';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { useSyncStore } from '@/features/sync/state/syncStore';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

import { deleteNutritionGoals, recordBodyMetricsConsent } from '../data/goalsRemote';
import { useNutritionGoalsStore } from './nutritionGoalsStore';

export type GoalsSyncAvailability = 'available' | 'notConfigured' | 'signedOut' | 'noCloudConsent';

/**
 * The separate, explicit consent to sync calculator data (body measurements). Giving it is
 * recorded server-side first; withdrawing it deletes the server copy before the switch
 * turns off, so a failure (offline) never leaves data behind silently.
 */
export function useGoalsSync() {
  const session = useAuthStore((s) => s.session);
  const cloudConsent = useProfileStore((s) => !!s.cloudConsentAt);
  const consentAt = useNutritionGoalsStore((s) => s.syncConsentAt);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const userId = session?.user.id ?? null;

  const availability: GoalsSyncAvailability = !isSupabaseConfigured || !supabase ? 'notConfigured' : !userId ? 'signedOut' : !cloudConsent ? 'noCloudConsent' : 'available';

  const run = async (work: () => Promise<void>) => {
    if (!supabase || !userId) return false;
    setBusy(true);
    setError(false);
    try {
      await work();
      return true;
    } catch {
      setError(true);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const enable = () =>
    run(async () => {
      await recordBodyMetricsConsent(supabase!, true);
      useNutritionGoalsStore.getState().setSyncConsent(true);
      void useSyncStore.getState().syncNow();
    });

  const disable = () =>
    run(async () => {
      await deleteNutritionGoals(supabase!, userId!);
      await recordBodyMetricsConsent(supabase!, false);
      useNutritionGoalsStore.getState().setSyncConsent(false);
    });

  return { enabled: !!consentAt, availability, busy, error, enable, disable };
}
