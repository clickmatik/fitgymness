import { useState } from 'react';

import { getDb } from '@/db/client';
import { useAuthStore } from '@/features/auth/state/authStore';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { resetTableSync } from '@/features/sync/data/syncEngine';
import { useSyncStore, whenSyncIdle } from '@/features/sync/state/syncStore';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

import { deleteRemoteBodyLogs, recordBodyLogConsent } from '../data/bodySyncRemote';
import { useBodySyncStore } from './bodySyncStore';

export type BodySyncAvailability = 'available' | 'notConfigured' | 'signedOut' | 'noCloudConsent';

/**
 * The separate, explicit consent to sync the body log. Giving it is recorded server-side first;
 * withdrawing it deletes the server rows before the switch turns off, so a failure (offline)
 * never leaves data behind silently. Afterwards the local rows are pending again, so giving the
 * consent later uploads them.
 */
export function useBodySync() {
  const session = useAuthStore((s) => s.session);
  const cloudConsent = useProfileStore((s) => !!s.cloudConsentAt);
  const consentAt = useBodySyncStore((s) => s.syncConsentAt);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const userId = session?.user.id ?? null;

  const availability: BodySyncAvailability = !isSupabaseConfigured || !supabase ? 'notConfigured' : !userId ? 'signedOut' : !cloudConsent ? 'noCloudConsent' : 'available';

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
      await recordBodyLogConsent(supabase!, true);
      useBodySyncStore.getState().setSyncConsent(true);
      void useSyncStore.getState().syncNow();
    });

  const disable = () =>
    run(async () => {
      await whenSyncIdle();
      await deleteRemoteBodyLogs(supabase!, userId!);
      await recordBodyLogConsent(supabase!, false);
      useBodySyncStore.getState().setSyncConsent(false);
      await resetTableSync(await getDb(), 'body_logs');
      void useSyncStore.getState().refreshPending();
    });

  return { enabled: !!consentAt, availability, busy, error, enable, disable };
}
