import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { syncKvStorage } from '@/lib/kvStorage';
import type { WeightUnit } from '@/lib/units';

import { BARS, PLATES } from '../domain/plates';

/** Plate calculator preferences, per unit (kg and lb plates are different sets). Device only. */
interface PlatesState {
  bar: Record<WeightUnit, number>;
  available: Record<WeightUnit, number[]>;
  setBar: (unit: WeightUnit, bar: number) => void;
  togglePlate: (unit: WeightUnit, plate: number) => void;
}

const valid = (list: unknown, allowed: readonly number[]): number[] =>
  Array.isArray(list) ? allowed.filter((p) => list.includes(p)) : [...allowed];

export const usePlatesStore = create<PlatesState>()(
  persist(
    (set, get) => ({
      bar: { kg: 20, lb: 45 },
      available: { kg: [...PLATES.kg], lb: [...PLATES.lb] },
      setBar: (unit, bar) => {
        if (BARS[unit].includes(bar)) set({ bar: { ...get().bar, [unit]: bar } });
      },
      togglePlate: (unit, plate) => {
        const current = get().available[unit];
        const next = current.includes(plate) ? current.filter((p) => p !== plate) : PLATES[unit].filter((p) => p === plate || current.includes(p));
        set({ available: { ...get().available, [unit]: next } });
      },
    }),
    {
      name: 'fitgymness.plates',
      version: 1,
      storage: createJSONStorage(() => syncKvStorage),
      partialize: (s) => ({ bar: s.bar, available: s.available }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<PlatesState>;
        return {
          ...current,
          bar: {
            kg: BARS.kg.includes(p.bar?.kg as number) ? (p.bar?.kg as number) : current.bar.kg,
            lb: BARS.lb.includes(p.bar?.lb as number) ? (p.bar?.lb as number) : current.bar.lb,
          },
          available: { kg: valid(p.available?.kg, PLATES.kg), lb: valid(p.available?.lb, PLATES.lb) },
        };
      },
    },
  ),
);
