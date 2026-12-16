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

  it('turning sync on uploads only data that was actually edited here', () => {
    useNutritionGoalsStore.setState({ editedAt: null, dirtyAt: null, remoteAt: null, syncConsentAt: null });
    // Untouched device: nothing to upload, so it will receive the server copy instead.
    useNutritionGoalsStore.getState().setSyncConsent(true);
    expect(useNutritionGoalsStore.getState()).toMatchObject({ dirtyAt: null, remoteAt: null });
    expect(useNutritionGoalsStore.getState().syncConsentAt).not.toBeNull();
    useNutritionGoalsStore.getState().setSyncConsent(false);
    // Edited device: the edit time (not the moment of consent) competes with the server copy.
    useNutritionGoalsStore.getState().setInputs({ weightKg: 70 });
    const { editedAt } = useNutritionGoalsStore.getState();
    useNutritionGoalsStore.setState({ dirtyAt: null });
    useNutritionGoalsStore.getState().setSyncConsent(true);
    expect(useNutritionGoalsStore.getState().dirtyAt).toBe(editedAt);
  });

  it('clears dirty only for the uploaded edit and applies the server copy without marking it dirty', () => {
    useNutritionGoalsStore.getState().setInputs({ heightCm: 170 });
    const first = useNutritionGoalsStore.getState().dirtyAt as string;
    useNutritionGoalsStore.setState({ dirtyAt: '2099-01-01T00:00:00.000Z' });
    useNutritionGoalsStore.getState().clearDirty(first);
    expect(useNutritionGoalsStore.getState().dirtyAt).toBe('2099-01-01T00:00:00.000Z');
    useNutritionGoalsStore.getState().clearDirty('2099-01-01T00:00:00.000Z');
    expect(useNutritionGoalsStore.getState().dirtyAt).toBeNull();
    const inputs = { sex: 'female' as const, heightCm: 160, weightKg: 55, activity: 'light' as const, goal: 'maintain' as const, pace: 'gentle' as const };
    useNutritionGoalsStore.getState().applyRemote({ inputs, screening: 'clear', targets: null }, '2026-12-16T12:00:00.000Z');
    expect(useNutritionGoalsStore.getState()).toMatchObject({ inputs, screening: 'clear', dirtyAt: null, remoteAt: '2026-12-16T12:00:00.000Z', editedAt: '2026-12-16T12:00:00.000Z' });
  });
});
