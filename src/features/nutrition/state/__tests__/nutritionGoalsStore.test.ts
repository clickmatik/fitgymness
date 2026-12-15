// jest.mock calls are hoisted above these imports by babel-jest.
import { useNutritionGoalsStore } from '../nutritionGoalsStore';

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

describe('nutritionGoalsStore', () => {
  it('a referral removes previously computed targets; clearAll wipes everything', () => {
    const s = useNutritionGoalsStore.getState();
    s.setScreening('clear');
    s.setInputs({ sex: 'male', heightCm: 180, weightKg: 80 });
    s.setTargets({ kcal: 2760, proteinG: 128, carbsG: 389, fatG: 77, method: 'mifflin_st_jeor' });
    expect(useNutritionGoalsStore.getState().targets?.kcal).toBe(2760);
    useNutritionGoalsStore.getState().setScreening('referred');
    expect(useNutritionGoalsStore.getState().targets).toBeNull();
    useNutritionGoalsStore.getState().clearAll();
    expect(useNutritionGoalsStore.getState()).toMatchObject({ screening: null, targets: null, inputs: { sex: null, heightCm: null } });
  });
});
