import { durationOf, hoursMinutes, latestPerNight, normalizeSleepQuality, summarize, validateSleep, type SleepLog } from '../sleep';

const log = (over: Partial<SleepLog>): SleepLog => ({ id: 'a', date: '2026-12-16', bedMinutes: 23 * 60 + 30, wakeMinutes: 7 * 60, quality: null, updatedAt: '2026-12-16T08:00:00.000Z', ...over });

describe('sleep domain', () => {
  it('validates typed times across midnight', () => {
    expect(validateSleep('23:30', '7.00', 4)).toEqual({ ok: true, draft: { bedMinutes: 1410, wakeMinutes: 420, quality: 4, durationMinutes: 450 } });
    expect(validateSleep('01:15', '09:00', null)).toEqual({ ok: true, draft: { bedMinutes: 75, wakeMinutes: 540, quality: null, durationMinutes: 465 } });
    expect(validateSleep('', 'x', null)).toEqual({ ok: false, errors: ['bedEmpty', 'wakeInvalid'] });
    expect(validateSleep('25:00', '', null)).toEqual({ ok: false, errors: ['bedInvalid', 'wakeEmpty'] });
    expect(validateSleep('23:00', '23:10', null)).toEqual({ ok: false, errors: ['tooShort'] });
    expect(validateSleep('23:00', '23:00', null)).toEqual({ ok: false, errors: ['tooShort'] });
    expect(validateSleep('23:00', '22:00', null)).toEqual({ ok: false, errors: ['tooLong'] }); // 23 h: a typo
    expect(validateSleep('22:00', '14:00', null).ok).toBe(true); // exactly 16 h
    expect(validateSleep('23:00', '07:00', 9 as never)).toMatchObject({ ok: true, draft: { quality: null } });
  });

  it('normalizes quality and formats durations', () => {
    expect(normalizeSleepQuality(3)).toBe(3);
    expect(normalizeSleepQuality(0)).toBeNull();
    expect(normalizeSleepQuality('3')).toBeNull();
    expect(hoursMinutes(450)).toEqual({ hours: 7, minutes: 30 });
    expect(hoursMinutes(-5)).toEqual({ hours: 0, minutes: 0 });
    expect(durationOf(log({}))).toBe(450);
  });

  it('averages only logged nights', () => {
    expect(summarize([])).toEqual({ nights: 0, averageMinutes: null, averageQuality: null });
    expect(summarize([log({ quality: 4 }), log({ id: 'b', date: '2026-12-15', bedMinutes: 0, wakeMinutes: 360, quality: 3 }), log({ id: 'c', date: '2026-12-14', quality: null })])).toEqual({
      nights: 3,
      averageMinutes: 420, // (450 + 360 + 450) / 3
      averageQuality: 3.5,
    });
  });

  it('keeps the latest entry per night, newest night first', () => {
    const out = latestPerNight([
      log({ id: 'x', updatedAt: '2026-12-16T08:00:00.000Z' }),
      log({ id: 'y', updatedAt: '2026-12-16T09:00:00.000Z', quality: 5 }),
      log({ id: 'z', date: '2026-12-15' }),
      log({ id: 'w', date: '2026-12-15' }), // same updatedAt → higher id wins
    ]);
    expect(out.map((l) => l.id)).toEqual(['y', 'z']);
  });
});
