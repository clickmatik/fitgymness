import { draftFromSession, parseClock, resolveSessionTimes } from '../sessionTimes';

// Local times (no Z): the editor works in the device's wall clock.
const NOW = new Date(2026, 11, 16, 20, 0);
const iso = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).toISOString();

describe('parseClock', () => {
  it('accepts 24-hour times with colon or dot', () => {
    expect(parseClock('18:30')).toEqual({ hours: 18, minutes: 30 });
    expect(parseClock(' 8.05 ')).toEqual({ hours: 8, minutes: 5 });
    expect(parseClock('0:00')).toEqual({ hours: 0, minutes: 0 });
  });
  it('rejects anything else', () => {
    for (const bad of ['', '24:00', '12:60', '1230', '12:5', 'ab:cd', '-1:00']) expect(parseClock(bad)).toBeNull();
  });
});

describe('draftFromSession', () => {
  it('pre-fills local date, time and whole-minute duration', () => {
    expect(draftFromSession(iso(15, 18, 5), iso(15, 19, 17))).toEqual({ dateKey: '2026-12-15', time: '18:05', duration: '72' });
    expect(draftFromSession(iso(15, 7, 0), null)).toEqual({ dateKey: '2026-12-15', time: '07:00', duration: '' });
  });
});

describe('resolveSessionTimes', () => {
  it('moves a workout to another day and time with a duration', () => {
    expect(resolveSessionTimes({ dateKey: '2026-12-14', time: '18:30', duration: '60' }, NOW)).toEqual({
      ok: true,
      startedAt: iso(14, 18, 30),
      endedAt: iso(14, 19, 30),
    });
  });

  it('allows an unknown duration', () => {
    expect(resolveSessionTimes({ dateKey: '2026-12-14', time: '18:30', duration: ' ' }, NOW)).toEqual({ ok: true, startedAt: iso(14, 18, 30), endedAt: null });
  });

  it('crosses midnight when the duration does', () => {
    const r = resolveSessionTimes({ dateKey: '2026-12-14', time: '23:30', duration: '90' }, NOW);
    expect(r).toEqual({ ok: true, startedAt: iso(14, 23, 30), endedAt: iso(15, 1, 0) });
  });

  it('rejects the future, including an end time after now', () => {
    expect(resolveSessionTimes({ dateKey: '2026-12-17', time: '10:00', duration: '' }, NOW)).toEqual({ ok: false, error: 'future' });
    expect(resolveSessionTimes({ dateKey: '2026-12-16', time: '19:30', duration: '45' }, NOW)).toEqual({ ok: false, error: 'future' });
    expect(resolveSessionTimes({ dateKey: '2026-12-16', time: '19:00', duration: '60' }, NOW).ok).toBe(true);
  });

  it('validates date, time and duration', () => {
    expect(resolveSessionTimes({ dateKey: '2026-02-30', time: '10:00', duration: '' }, NOW)).toEqual({ ok: false, error: 'date' });
    expect(resolveSessionTimes({ dateKey: '2026-12-14', time: '25:00', duration: '' }, NOW)).toEqual({ ok: false, error: 'time' });
    for (const d of ['0', '721', '1.5', '-5', 'una hora']) {
      expect(resolveSessionTimes({ dateKey: '2026-12-14', time: '10:00', duration: d }, NOW)).toEqual({ ok: false, error: 'duration' });
    }
    expect(resolveSessionTimes({ dateKey: '2026-12-14', time: '10:00', duration: '720' }, NOW).ok).toBe(true);
  });
});
