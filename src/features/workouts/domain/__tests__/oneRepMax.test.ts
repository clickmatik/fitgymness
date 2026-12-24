import { oneRepMaxFrom, percentTable, roundToStep } from '../oneRepMax';

describe('oneRepMax', () => {
  it('estimates with Epley and rejects reps outside 1–12', () => {
    expect(oneRepMaxFrom(100, 5)).toBe(116.7);
    expect(oneRepMaxFrom(100, 1)).toBe(100);
    expect(oneRepMaxFrom(100, 13)).toBeNull();
    expect(oneRepMaxFrom(0, 5)).toBeNull();
  });

  it('rounds the percentages to a loadable step', () => {
    expect(roundToStep(87.4, 2.5)).toBe(87.5);
    expect(roundToStep(211, 5)).toBe(210);
    const rows = percentTable(116.7, 2.5);
    expect(rows[0]).toEqual({ percent: 100, weight: 117.5 });
    expect(rows.find((r) => r.percent === 80)).toEqual({ percent: 80, weight: 92.5 });
    expect(rows).toHaveLength(11);
  });
});
