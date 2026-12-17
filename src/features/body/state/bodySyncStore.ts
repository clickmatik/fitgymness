import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { syncKvStorage } from '@/lib/kvStorage';

interface BodySyncState {
  /** Explicit consent to sync the body log ('body_log_sync'); null = this device only. */
  syncConsentAt: string | null;
  setSyncConsent: (granted: boolean) => void;
}

/** Per-device switch, like the calculator's: the body log stays here unless the user opts in. */
export const useBodySyncStore = create<BodySyncState>()(
  persist(
    (set) => ({
      syncConsentAt: null,
      setSyncConsent: (granted) => set({ syncConsentAt: granted ? new Date().toISOString() : null }),
    }),
    { name: 'fitgymness.body-sync', version: 1, storage: createJSONStorage(() => syncKvStorage) },
  ),
);
