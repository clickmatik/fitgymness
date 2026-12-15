import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { syncKvStorage } from '@/lib/kvStorage';

import { DEFAULT_HOME_LAYOUT, moveCard, normalizeLayout, setCardHidden, type HomeCardId, type HomeLayout } from '../domain/homeCards';

interface HomeLayoutState {
  layout: HomeLayout;
  move: (id: HomeCardId, direction: -1 | 1) => void;
  setHidden: (id: HomeCardId, hidden: boolean) => void;
  reset: () => void;
}

/** Home card order and visibility. A device preference (not health data), kept locally. */
export const useHomeLayoutStore = create<HomeLayoutState>()(
  persist(
    (set) => ({
      layout: DEFAULT_HOME_LAYOUT,
      move: (id, direction) => set((s) => ({ layout: moveCard(s.layout, id, direction) })),
      setHidden: (id, hidden) => set((s) => ({ layout: setCardHidden(s.layout, id, hidden) })),
      reset: () => set({ layout: DEFAULT_HOME_LAYOUT }),
    }),
    {
      name: 'fitgymness.home',
      version: 1,
      storage: createJSONStorage(() => syncKvStorage),
      partialize: (s) => ({ layout: s.layout }),
      // Stored layouts from older versions are repaired (unknown ids dropped, new cards added).
      merge: (persisted, current) => ({ ...current, layout: normalizeLayout((persisted as { layout?: unknown } | undefined)?.layout) }),
    },
  ),
);
