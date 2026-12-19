import { breathAt, cycleSeconds, sessionSeconds } from '../breathing';

describe('breathing', () => {
  it('walks the phases of a cycle', () => {
    expect(cycleSeconds('box')).toBe(16);
    expect(breathAt('box', 1, 0)).toMatchObject({ phase: 'inhale', secondsLeft: 4, cycles: 0, done: false });
    expect(breathAt('box', 1, 4500)).toMatchObject({ phase: 'hold', secondsLeft: 4 });
    expect(breathAt('box', 1, 11_000)).toMatchObject({ phase: 'exhale', secondsLeft: 1 });
    expect(breathAt('box', 1, 17_000)).toMatchObject({ phase: 'inhale', cycles: 1 });
  });

  it('ends on a whole cycle', () => {
    expect(sessionSeconds('relax', 1)).toBe(76); // 4 cycles of 19 s
    expect(breathAt('relax', 1, 75_900).done).toBe(false);
    expect(breathAt('relax', 1, 76_000)).toMatchObject({ done: true, cycles: 4 });
  });

  it('calm has no hold', () => {
    expect(breathAt('calm', 3, 5000)).toMatchObject({ phase: 'exhale', secondsLeft: 5 });
  });
});
