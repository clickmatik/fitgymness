import { currentEffort, effortOptions, effortPatch } from '../effort';

describe('effort', () => {
  const blank = { rir: null, rpe: null };
  it('lists options per scale', () => {
    expect(effortOptions('rir')).toEqual([0, 1, 2, 3, 4, 5]);
    expect(effortOptions('rpe')).toEqual([6, 7, 8, 9, 10]);
    expect(effortOptions('off')).toEqual([]);
  });
  it('selects, toggles off, and only touches the chosen scale', () => {
    expect(effortPatch('rir', 2, blank)).toEqual({ rir: 2 });
    expect(effortPatch('rir', 2, { rir: 2, rpe: null })).toEqual({ rir: null });
    expect(effortPatch('rpe', 8, { rir: 1, rpe: null })).toEqual({ rpe: 8 });
    expect(effortPatch('off', 8, blank)).toEqual({});
    expect(currentEffort('rpe', { rir: 1, rpe: 9 })).toBe(9);
  });
});
