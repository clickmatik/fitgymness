import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { syncKvStorage } from '@/lib/kvStorage';

import type { SeenSupports } from '../domain/social';

interface SeenState {
  /** Per account: supports already seen on each own post. Device only. */
  byUser: Record<string, SeenSupports>;
  markSeen: (userId: string, seen: SeenSupports) => void;
}

/** What the user has already seen in Friends, so the app can say what is new (no push). */
export const useSocialSeenStore = create<SeenState>()(
  persist(
    (set) => ({
      byUser: {},
      markSeen: (userId, seen) => set((s) => ({ byUser: { ...s.byUser, [userId]: seen } })),
    }),
    { name: 'fitgymness.socialSeen', storage: createJSONStorage(() => syncKvStorage) },
  ),
);
