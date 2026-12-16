import { HABIT_SUGGESTIONS } from '@/content/habitSuggestions';

import {
  dayProgress,
  DEFAULT_HABIT_ICON,
  HABIT_ICONS,
  habitsForDay,
  habitWeek,
  isDueOn,
  normalizeHabitIcon,
  normalizeHabitWeekdays,
  reorder,
  validateHabit,
  weekStartKey,
  type Habit,
} from '../habits';

const MON_WED_FRI = 0b0010101;
const habit = (over: Partial<Habit> = {}): Habit => ({ id: 'h1', name: 'Caminar', icon: 'walk-outline', weekdays: 127, paused: false, position: 0, ...over });

// 2026-12-14 is a Monday.
describe('habits domain', () => {
  it('validates and cleans a draft', () => {
    expect(validateHabit({ name: '  Leer   15 min ', icon: 'book-outline', weekdays: 127, paused: false })).toEqual({
      ok: true,
      habit: { name: 'Leer 15 min', icon: 'book-outline', weekdays: 127, paused: false },
    });
    expect(validateHabit({ name: '   ', icon: 'book-outline', weekdays: 127, paused: false })).toEqual({ ok: false, error: 'nameEmpty' });
    expect(validateHabit({ name: 'x'.repeat(61), icon: 'book-outline', weekdays: 127, paused: false })).toEqual({ ok: false, error: 'nameTooLong' });
    expect(validateHabit({ name: 'Leer', icon: 'book-outline', weekdays: 0, paused: false })).toEqual({ ok: false, error: 'noDays' });
    const v = validateHabit({ name: 'Leer', icon: 'rocket' as never, weekdays: 1, paused: true });
    expect(v.ok && v.habit.icon).toBe(DEFAULT_HABIT_ICON);
  });

  it('normalizes stored values', () => {
    expect(normalizeHabitIcon('moon-outline')).toBe('moon-outline');
    expect(normalizeHabitIcon('skull')).toBe(DEFAULT_HABIT_ICON);
    expect(normalizeHabitWeekdays(MON_WED_FRI)).toBe(MON_WED_FRI);
    expect(normalizeHabitWeekdays(0)).toBe(127);
    expect(normalizeHabitWeekdays(999)).toBe(127);
  });

  it('knows which days a habit is due; paused habits are never due', () => {
    const h = habit({ weekdays: MON_WED_FRI });
    expect(isDueOn(h, '2026-12-14')).toBe(true); // Monday
    expect(isDueOn(h, '2026-12-15')).toBe(false); // Tuesday
    expect(isDueOn(h, '2026-12-20')).toBe(false); // Sunday
    expect(isDueOn({ ...h, paused: true }, '2026-12-14')).toBe(false);
  });

  it('lists due habits plus extra ones done that day, by position', () => {
    const a = habit({ id: 'a', position: 1 });
    const b = habit({ id: 'b', position: 0, weekdays: MON_WED_FRI });
    const c = habit({ id: 'c', position: 2, paused: true });
    const tuesday = habitsForDay([a, b, c], new Set(['b']), '2026-12-15');
    expect(tuesday.map((i) => [i.habit.id, i.done, i.extra])).toEqual([
      ['b', true, true],
      ['a', false, false],
    ]);
    expect(dayProgress(tuesday)).toEqual({ done: 1, total: 2 });
    expect(habitsForDay([a, b, c], new Set(), '2026-12-14').map((i) => i.habit.id)).toEqual(['b', 'a']);
  });

  it('summarises a week without marking misses', () => {
    expect(weekStartKey('2026-12-17')).toBe('2026-12-14');
    expect(weekStartKey('2026-12-14')).toBe('2026-12-14');
    expect(weekStartKey('2026-12-20')).toBe('2026-12-14');
    const done = new Set(['2026-12-14', '2026-12-16', '2026-12-17', '2026-12-13', '2026-12-21']);
    expect(habitWeek(habit({ weekdays: MON_WED_FRI }), done, '2026-12-18')).toEqual({ planned: 3, done: 3 });
    expect(habitWeek(habit({ paused: true }), done, '2026-12-18')).toEqual({ planned: 0, done: 3 });
  });

  it('reorders ids', () => {
    expect(reorder(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(reorder(['a', 'b', 'c'], 'c', 1)).toBeNull();
    expect(reorder(['a'], 'x', 1)).toBeNull();
  });

  it('ships valid suggestions', () => {
    for (const s of HABIT_SUGGESTIONS) {
      expect(HABIT_ICONS).toContain(s.icon);
      expect(validateHabit({ name: s.name.es, icon: s.icon, weekdays: 127, paused: false }).ok).toBe(true);
      expect(validateHabit({ name: s.name.en, icon: s.icon, weekdays: 127, paused: false }).ok).toBe(true);
    }
  });
});
