import { addDays } from '@/features/nutrition/domain/dates';

import {
  dailySeries,
  isValidLogAmount,
  litres,
  normalizeWaterGoal,
  parseMl,
  QUICK_AMOUNTS_ML,
  GOAL_PRESETS_ML,
  totalMl,
  validateGoal,
  validateLogAmount,
  waterProgress,
} from '../hydration';

describe('hydration domain', () => {
  it('parses whole millilitres only', () => {
    expect(parseMl(' 250 ')).toBe(250);
    expect(parseMl('')).toBeNull();
    expect(parseMl('2.5')).toBeNull();
    expect(parseMl('-5')).toBeNull();
    expect(parseMl('abc')).toBeNull();
    expect(parseMl('123456')).toBeNull();
  });

  it('validates a logged amount', () => {
    expect(validateLogAmount('330')).toEqual({ ok: true, ml: 330 });
    expect(validateLogAmount('')).toEqual({ ok: false, error: 'empty' });
    expect(validateLogAmount('1,5')).toEqual({ ok: false, error: 'invalid' });
    expect(validateLogAmount('5')).toEqual({ ok: false, error: 'tooSmall' });
    expect(validateLogAmount('3001')).toEqual({ ok: false, error: 'tooLarge' });
    expect(validateLogAmount('3000')).toEqual({ ok: true, ml: 3000 });
    expect(isValidLogAmount(250.5)).toBe(false);
    for (const q of QUICK_AMOUNTS_ML) expect(isValidLogAmount(q)).toBe(true);
  });

  it('validates and normalizes the goal', () => {
    expect(validateGoal('2000')).toEqual({ ok: true, ml: 2000 });
    expect(validateGoal('400')).toEqual({ ok: false, error: 'tooSmall' });
    expect(validateGoal('7000')).toEqual({ ok: false, error: 'tooLarge' });
    expect(normalizeWaterGoal(2500)).toBe(2500);
    expect(normalizeWaterGoal('2500')).toBe(2500);
    expect(normalizeWaterGoal(2500.5)).toBeNull();
    expect(normalizeWaterGoal(100)).toBeNull();
    expect(normalizeWaterGoal(null)).toBeNull();
    expect(normalizeWaterGoal(undefined)).toBeNull();
    for (const p of GOAL_PRESETS_ML) expect(normalizeWaterGoal(p)).toBe(p);
  });

  it('sums and reports progress', () => {
    expect(totalMl([])).toBe(0);
    expect(totalMl([{ amountMl: 250 }, { amountMl: 500 }])).toBe(750);
    expect(waterProgress(750, null)).toEqual({ totalMl: 750, goalMl: null, fraction: null, remainingMl: null, reached: false });
    expect(waterProgress(500, 2000)).toEqual({ totalMl: 500, goalMl: 2000, fraction: 0.25, remainingMl: 1500, reached: false });
    expect(waterProgress(2500, 2000)).toMatchObject({ fraction: 1, remainingMl: 0, reached: true });
    expect(waterProgress(500, 10).goalMl).toBeNull(); // an invalid goal is treated as none
  });

  it('formats litres', () => {
    expect(litres(1250)).toBe(1.25);
    expect(litres(333)).toBe(0.33);
    expect(litres(0)).toBe(0);
  });

  it('builds a daily series with zeros for empty days', () => {
    expect(dailySeries({ '2026-12-15': 500, '2026-12-13': 250 }, '2026-12-16', 4, addDays)).toEqual([
      { date: '2026-12-13', totalMl: 250 },
      { date: '2026-12-14', totalMl: 0 },
      { date: '2026-12-15', totalMl: 500 },
      { date: '2026-12-16', totalMl: 0 },
    ]);
  });
});
