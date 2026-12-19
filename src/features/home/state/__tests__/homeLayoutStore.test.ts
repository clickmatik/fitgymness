import { useHomeLayoutStore } from '../homeLayoutStore';

const mockMem = new Map<string, string>();
jest.mock('@/lib/kvStorage', () => ({
  syncKvStorage: {
    getItem: (k: string) => mockMem.get(k) ?? null,
    setItem: (k: string, v: string) => void mockMem.set(k, v),
    removeItem: (k: string) => void mockMem.delete(k),
  },
}));

describe('homeLayoutStore', () => {
  it('moves, hides, persists and resets', () => {
    const s = useHomeLayoutStore.getState();
    s.move('week', -1);
    s.setHidden('quickLog', true);
    expect(useHomeLayoutStore.getState().layout).toEqual({ order: ['today', 'workout', 'nutrition', 'water', 'habits', 'sleep', 'week', 'quickLog', 'victory', 'lastWorkout'], hidden: ['quickLog'] });
    expect(JSON.parse(mockMem.get('fitgymness.home') as string).state).toEqual({ layout: useHomeLayoutStore.getState().layout });
    useHomeLayoutStore.getState().reset();
    expect(useHomeLayoutStore.getState().layout.hidden).toEqual([]);
  });

  it('repairs a stored layout on rehydrate', async () => {
    mockMem.set('fitgymness.home', JSON.stringify({ state: { layout: { order: ['lastWorkout', 'bogus'], hidden: ['bogus', 'lastWorkout'] } }, version: 1 }));
    await useHomeLayoutStore.persist.rehydrate();
    expect(useHomeLayoutStore.getState().layout).toEqual({ order: ['today', 'workout', 'nutrition', 'water', 'habits', 'sleep', 'quickLog', 'week', 'victory', 'lastWorkout'], hidden: ['lastWorkout'] });
  });
});
