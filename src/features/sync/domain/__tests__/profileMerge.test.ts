import { preferencesFromRemote, shouldApplyRemoteProfile } from '../profileMerge';

describe('shouldApplyRemoteProfile', () => {
  const remote = '2026-12-10T10:00:00.000000+00:00';
  it('applies a newer server profile on a fresh device', () => {
    expect(shouldApplyRemoteProfile({ remoteUpdatedAt: remote, localDirtyAt: null, lastRemoteAt: null })).toBe(true);
  });
  it('skips what this device already has or uploaded', () => {
    expect(shouldApplyRemoteProfile({ remoteUpdatedAt: remote, localDirtyAt: null, lastRemoteAt: '2026-12-10T10:00:00.000Z' })).toBe(false);
  });
  it('keeps newer local edits (they upload next)', () => {
    expect(shouldApplyRemoteProfile({ remoteUpdatedAt: remote, localDirtyAt: '2026-12-11T00:00:00.000Z', lastRemoteAt: null })).toBe(false);
    expect(shouldApplyRemoteProfile({ remoteUpdatedAt: remote, localDirtyAt: '2026-12-09T00:00:00.000Z', lastRemoteAt: null })).toBe(true);
  });
  it('ignores missing or invalid timestamps', () => {
    expect(shouldApplyRemoteProfile({ remoteUpdatedAt: null, localDirtyAt: null, lastRemoteAt: null })).toBe(false);
    expect(shouldApplyRemoteProfile({ remoteUpdatedAt: 'x', localDirtyAt: null, lastRemoteAt: null })).toBe(false);
  });

  it('keeps only known equipment, once, and tolerates servers without the field', () => {
    const base = { goals: [], experience: null, weekly_days: null, session_minutes: null, location: null, limitations: '' };
    expect(preferencesFromRemote({ ...base, equipment: ['dumbbell', 'jetpack', 'band', 'dumbbell', 'bodyweight'] }).equipment).toEqual(['dumbbell', 'band']);
    expect(preferencesFromRemote(base).equipment).toEqual([]);
  });
  it('sanitizes avoided exercises and tolerates servers without the field', () => {
    const base = { goals: [], experience: null, weekly_days: null, session_minutes: null, location: null, limitations: '' };
    expect(preferencesFromRemote({ ...base, avoided_exercises: [' squat ', '', 'squat', 'x'.repeat(81), 'bench-press'] }).avoidedExercises).toEqual(['squat', 'bench-press']);
    expect(preferencesFromRemote(base).avoidedExercises).toEqual([]);
  });
  it('sanitizes diet and allergens and tolerates servers without the fields', () => {
    const base = { goals: [], experience: null, weekly_days: null, session_minutes: null, location: null, limitations: '' };
    const p = preferencesFromRemote({ ...base, diet: 'vegan', allergens: ['milk', 'kiwi', 'gluten'] });
    expect(p.diet).toBe('vegan');
    expect(p.allergens).toEqual(['gluten', 'milk']);
    expect(preferencesFromRemote({ ...base, diet: 'carnivore' }).diet).toBeNull();
    expect(preferencesFromRemote(base).allergens).toEqual([]);
  });
  it('maps "your day" fields and drops invalid ones', () => {
    const base = { goals: [], experience: null, weekly_days: null, session_minutes: null, location: null, limitations: '' };
    const p = preferencesFromRemote({ ...base, household_size: 3, cooking_minutes: 30, food_budget: 'tight', meals_per_day: 9, training_time: 'morning', bedtime_minutes: 1380, wake_minutes: 420 });
    expect(p).toMatchObject({ householdSize: 3, cookingMinutes: 30, foodBudget: 'tight', mealsPerDay: null, trainingTime: 'morning', bedtimeMinutes: 1380, wakeMinutes: 420 });
    expect(preferencesFromRemote({ ...base, water_goal_ml: 2000 }).waterGoalMl).toBe(2000);
    expect(preferencesFromRemote({ ...base, water_goal_ml: '2500' }).waterGoalMl).toBe(2500);
    expect(preferencesFromRemote({ ...base, water_goal_ml: 99999 }).waterGoalMl).toBeNull();
    expect(preferencesFromRemote(base).foodBudget).toBeNull();
  });
});

describe('preferencesFromRemote', () => {
  it('maps and sanitizes server values', () => {
    expect(
      preferencesFromRemote({ goals: ['strength', 'flying'], experience: 'advanced', weekly_days: 9, session_minutes: 60, location: 'gym', limitations: null }),
    ).toEqual({ goals: ['strength'], experience: 'advanced', weeklyDays: null, sessionMinutes: 60, location: 'gym', equipment: [], avoidedExercises: [], limitations: '', diet: null, allergens: [], householdSize: null, cookingMinutes: null, foodBudget: null, mealsPerDay: null, trainingTime: null, bedtimeMinutes: null, wakeMinutes: null, waterGoalMl: null });
  });
});
