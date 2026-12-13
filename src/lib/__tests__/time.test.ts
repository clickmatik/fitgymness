import { formatDuration, secondsBetween, startOfWeek } from '../time';

describe('time', () => {
  it('formats durations', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(65)).toBe('1:05');
    expect(formatDuration(3600 + 2 * 60 + 3)).toBe('1:02:03');
    expect(formatDuration(-10)).toBe('0:00');
  });

  it('computes seconds between ISO timestamps (never negative)', () => {
    expect(secondsBetween('2026-01-01T10:00:00.000Z', '2026-01-01T11:00:30.000Z')).toBe(3630);
    expect(secondsBetween('2026-01-01T11:00:00.000Z', '2026-01-01T10:00:00.000Z')).toBe(0);
  });

  it('returns Monday as start of week', () => {
    const sunday = new Date(2026, 11, 13); // Sun 13 Dec 2026
    const monday = startOfWeek(sunday);
    expect(monday.getDay()).toBe(1);
    expect(monday.getDate()).toBe(7);
  });
});
