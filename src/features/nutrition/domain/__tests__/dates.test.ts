import { mealForTime } from '../dates';

describe('mealForTime', () => {
  const at = (h: number, m = 0) => new Date(2026, 11, 15, h, m);
  it('follows Spanish meal times', () => {
    expect(mealForTime(at(7))).toBe('breakfast');
    expect(mealForTime(at(10, 59))).toBe('breakfast');
    expect(mealForTime(at(11))).toBe('lunch');
    expect(mealForTime(at(15, 30))).toBe('lunch');
    expect(mealForTime(at(17))).toBe('snack');
    expect(mealForTime(at(20))).toBe('dinner');
    expect(mealForTime(at(0, 30))).toBe('breakfast');
  });
});
