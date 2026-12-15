import { nextSide, sideBalance, toggleSide } from '../sides';

describe('sides', () => {
  it('alternates left and right and keeps "no side"', () => {
    expect(nextSide('left')).toBe('right');
    expect(nextSide('right')).toBe('left');
    expect(nextSide(null)).toBeNull();
    expect(nextSide(undefined)).toBeNull();
  });

  it('toggles a side on and off', () => {
    expect(toggleSide(null, 'left')).toBe('left');
    expect(toggleSide('left', 'right')).toBe('right');
    expect(toggleSide('right', 'right')).toBeNull();
  });

  it('counts completed non-warm-up sets per side', () => {
    const s = (side: 'left' | 'right' | null, completed = true, setType = 'working') => ({ side, completed, setType });
    expect(sideBalance([s(null), s(null)])).toBeNull();
    expect(sideBalance([s('left'), s('right'), s('left'), s('right', false), s('left', true, 'warmup'), s(null)])).toEqual({ left: 2, right: 1 });
  });
});
