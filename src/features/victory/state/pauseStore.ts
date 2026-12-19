import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { localDateKey } from '@/features/nutrition/domain/dates';
import { syncKvStorage } from '@/lib/kvStorage';

import { endPause, startPause, type StreakPause } from '../domain/streak';

interface PauseState {
  pauses: StreakPause[];
  pause: () => void;
  resume: () => void;
}

/** Streak pauses (holidays, illness…). Kept on this device for now; not synced yet. */
export const usePauseStore = create<PauseState>()(
  persist(
    (set) => ({
      pauses: [],
      pause: () => set((s) => ({ pauses: startPause(s.pauses, localDateKey(new Date())) })),
      resume: () => set((s) => ({ pauses: endPause(s.pauses, localDateKey(new Date())) })),
    }),
    {
      name: 'fitgymness.streakPauses',
      storage: createJSONStorage(() => syncKvStorage),
      partialize: (s) => ({ pauses: s.pauses }),
    },
  ),
);
