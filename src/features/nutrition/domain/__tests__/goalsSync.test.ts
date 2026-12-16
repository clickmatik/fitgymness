import { goalsFromRemote, goalsToRemote, hasGoalsData, type GoalsSnapshot, type RemoteNutritionGoalsRow } from '../goalsSync';

const snapshot: GoalsSnapshot = {
  inputs: { sex: 'female', heightCm: 165.54, weightKg: 61.256, activity: 'moderate', goal: 'lose', pace: 'gentle' },
  screening: 'clear',
  targets: { kcal: 1850.4, proteinG: 120, carbsG: 190, fatG: 62, method: 'mifflin_st_jeor', setAt: '2026-12-16T10:00:00.000Z' },
};

describe('goalsToRemote', () => {
  it('maps every field, rounding to the column precision', () => {
    expect(goalsToRemote(snapshot)).toEqual({
      sex: 'female',
      height_cm: 165.5,
      weight_kg: 61.26,
      activity: 'moderate',
      goal: 'lose',
      pace: 'gentle',
      screening: 'clear',
      target_kcal: 1850,
      target_protein_g: 120,
      target_carbs_g: 190,
      target_fat_g: 62,
      target_method: 'mifflin_st_jeor',
      targets_set_at: '2026-12-16T10:00:00.000Z',
    });
  });
  it('never sends targets with a referral, nor out-of-range measurements', () => {
    const r = goalsToRemote({ ...snapshot, screening: 'referred', inputs: { ...snapshot.inputs, weightKg: 20 } });
    expect(r.target_kcal).toBeNull();
    expect(r.target_method).toBeNull();
    expect(r.weight_kg).toBeNull();
  });
});

describe('goalsFromRemote', () => {
  const row: RemoteNutritionGoalsRow = { ...goalsToRemote(snapshot), height_cm: '165.5', weight_kg: '61.26', updated_at: '2026-12-16T11:00:00Z' };
  it('round-trips, accepting numeric strings from the API', () => {
    const s = goalsFromRemote(row);
    expect(s.inputs).toEqual({ sex: 'female', heightCm: 165.5, weightKg: 61.26, activity: 'moderate', goal: 'lose', pace: 'gentle' });
    expect(s.screening).toBe('clear');
    expect(s.targets).toEqual({ kcal: 1850, proteinG: 120, carbsG: 190, fatG: 62, method: 'mifflin_st_jeor', setAt: '2026-12-16T10:00:00.000Z' });
  });
  it('drops invalid values and incomplete or referred targets', () => {
    const s = goalsFromRemote({ ...row, sex: 'x', activity: 'couch', goal: null, pace: 'fast', weight_kg: 400, target_fat_g: null });
    expect(s.inputs).toMatchObject({ sex: null, activity: null, goal: 'maintain', pace: 'gentle', weightKg: null });
    expect(s.targets).toBeNull();
    expect(goalsFromRemote({ ...row, screening: 'referred' }).targets).toBeNull();
    expect(goalsFromRemote({ ...row, target_kcal: 500 }).targets).toBeNull();
  });
  it('falls back to updated_at when the targets date is missing', () => {
    expect(goalsFromRemote({ ...row, targets_set_at: null }).targets?.setAt).toBe('2026-12-16T11:00:00.000Z');
  });
});

describe('hasGoalsData', () => {
  it('is false for an untouched calculator', () => {
    expect(hasGoalsData({ inputs: { sex: null, heightCm: null, weightKg: null, activity: null, goal: 'maintain', pace: 'gentle' }, screening: null, targets: null })).toBe(false);
    expect(hasGoalsData(snapshot)).toBe(true);
  });
});
