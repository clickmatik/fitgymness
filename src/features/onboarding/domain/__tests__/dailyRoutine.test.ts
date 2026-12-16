import { clockFromMinutes, minutesFromClock, normalizeCookingMinutes, normalizeFoodBudget, normalizeHouseholdSize, normalizeMealsPerDay, normalizeTrainingTime, sleepDurationMinutes } from '../dailyRoutine';
import { normalizeDailyRoutine, withPreferenceDefaults } from '../profile';

describe('daily routine values', () => {
  it('accepts only allowed choices and integer ranges', () => {
    expect(normalizeFoodBudget('tight')).toBe('tight');
    expect(normalizeFoodBudget('cheap')).toBeNull();
    expect(normalizeTrainingTime('evening')).toBe('evening');
    expect(normalizeTrainingTime(3)).toBeNull();
    expect(normalizeCookingMinutes(30)).toBe(30);
    expect(normalizeCookingMinutes(2)).toBeNull();
    expect(normalizeCookingMinutes(30.5)).toBeNull();
    expect(normalizeHouseholdSize(10)).toBe(10);
    expect(normalizeHouseholdSize(11)).toBeNull();
    expect(normalizeMealsPerDay(0)).toBeNull();
    expect(normalizeMealsPerDay('3')).toBeNull();
  });
  it('normalizes a whole set, nulling what is invalid', () => {
    expect(normalizeDailyRoutine({ householdSize: 2, cookingMinutes: 999, foodBudget: 'flexible', mealsPerDay: 4, trainingTime: 'x', bedtimeMinutes: 1439, wakeMinutes: 1440 })).toEqual({
      householdSize: 2,
      cookingMinutes: null,
      foodBudget: 'flexible',
      mealsPerDay: 4,
      trainingTime: null,
      bedtimeMinutes: 1439,
      wakeMinutes: null,
    });
    expect(withPreferenceDefaults({ goals: [] } as never).bedtimeMinutes).toBeNull();
  });
});

describe('clock times', () => {
  it('parses HH:MM into minutes after midnight, empty as not said', () => {
    expect(minutesFromClock('23:30')).toBe(1410);
    expect(minutesFromClock('7.05')).toBe(425);
    expect(minutesFromClock('  ')).toBeNull();
    expect(minutesFromClock('25:00')).toBe('invalid');
    expect(minutesFromClock('7')).toBe('invalid');
  });
  it('formats minutes back', () => {
    expect(clockFromMinutes(425)).toBe('07:05');
    expect(clockFromMinutes(0)).toBe('00:00');
    expect(clockFromMinutes(null)).toBe('');
  });
  it('computes sleep duration across midnight', () => {
    expect(sleepDurationMinutes(1410, 420)).toBe(450); // 23:30 → 07:00
    expect(sleepDurationMinutes(60, 480)).toBe(420); // 01:00 → 08:00
    expect(sleepDurationMinutes(600, 600)).toBeNull();
    expect(sleepDurationMinutes(null, 420)).toBeNull();
  });
});
