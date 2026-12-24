import { INTERVAL_PRESETS, intervalAt, intervalTotalSeconds, parseIntervalField } from '../intervals';

describe('interval timer', () => {
  const tabata = INTERVAL_PRESETS.tabata;

  it('totals without rest after the last round', () => {
    expect(intervalTotalSeconds(tabata)).toBe(10 + 8 * 20 + 7 * 10);
    expect(intervalTotalSeconds(INTERVAL_PRESETS.emom)).toBe(10 + 600);
  });

  it('walks through prepare, work, rest and done', () => {
    expect(intervalAt(tabata, 0)).toEqual({ phase: 'prepare', round: 0, secondsLeft: 10, totalLeft: 240 });
    expect(intervalAt(tabata, 9_500)).toMatchObject({ phase: 'prepare', secondsLeft: 1 });
    expect(intervalAt(tabata, 10_000)).toMatchObject({ phase: 'work', round: 1, secondsLeft: 20 });
    expect(intervalAt(tabata, 30_000)).toMatchObject({ phase: 'rest', round: 1, secondsLeft: 10 });
    expect(intervalAt(tabata, 40_000)).toMatchObject({ phase: 'work', round: 2, secondsLeft: 20 });
    // Last round: work only, then done.
    expect(intervalAt(tabata, 10_000 + 7 * 30_000 + 19_000)).toMatchObject({ phase: 'work', round: 8, secondsLeft: 1, totalLeft: 1 });
    expect(intervalAt(tabata, 240_000)).toEqual({ phase: 'done', round: 8, secondsLeft: 0, totalLeft: 0 });
  });

  it('EMOM never rests', () => {
    expect(intervalAt(INTERVAL_PRESETS.emom, 70_000)).toMatchObject({ phase: 'work', round: 2, secondsLeft: 60 });
  });

  it('validates the custom fields', () => {
    expect(parseIntervalField('45', 'workSeconds')).toBe(45);
    expect(parseIntervalField('4', 'workSeconds')).toBeNull();
    expect(parseIntervalField('0', 'restSeconds')).toBe(0);
    expect(parseIntervalField('51', 'rounds')).toBeNull();
    expect(parseIntervalField('1.5', 'rounds')).toBeNull();
  });
});
