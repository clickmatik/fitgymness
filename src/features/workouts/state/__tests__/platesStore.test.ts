// jest.mock calls are hoisted above these imports by babel-jest.
import { usePlatesStore } from '../platesStore';

describe('platesStore', () => {
  it('toggles plates keeping the standard order and only accepts known bars', () => {
    const s = usePlatesStore.getState();
    s.togglePlate('kg', 15);
    expect(usePlatesStore.getState().available.kg).toEqual([25, 20, 10, 5, 2.5, 1.25]);
    usePlatesStore.getState().togglePlate('kg', 15);
    expect(usePlatesStore.getState().available.kg).toEqual([25, 20, 15, 10, 5, 2.5, 1.25]);
    usePlatesStore.getState().setBar('kg', 15);
    usePlatesStore.getState().setBar('kg', 17);
    expect(usePlatesStore.getState().bar.kg).toBe(15);
    expect(usePlatesStore.getState().bar.lb).toBe(45);
  });
});

jest.mock('@/lib/kvStorage', () => {
  const mem = new Map<string, string>();
  return {
    syncKvStorage: {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    },
  };
});
