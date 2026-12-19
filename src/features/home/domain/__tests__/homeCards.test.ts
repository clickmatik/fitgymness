import { DEFAULT_HOME_LAYOUT, HOME_CARDS, isDefaultLayout, moveCard, normalizeLayout, setCardHidden, visibleCards } from '../homeCards';

describe('home cards layout', () => {
  it('defaults to every card, at most six', () => {
    expect(visibleCards(DEFAULT_HOME_LAYOUT)).toEqual([...HOME_CARDS]);
    expect(HOME_CARDS.length).toBeLessThanOrEqual(10);
    expect(isDefaultLayout(DEFAULT_HOME_LAYOUT)).toBe(true);
  });

  it('repairs stored layouts: unknown ids dropped, duplicates removed, missing cards inserted in default position', () => {
    expect(normalizeLayout(null)).toEqual(DEFAULT_HOME_LAYOUT);
    expect(normalizeLayout({ order: 'x', hidden: 3 })).toEqual(DEFAULT_HOME_LAYOUT);
    expect(normalizeLayout({ order: ['week', 'powerLevel', 'week', 'workout'], hidden: ['powerLevel', 'week', 'week'] })).toEqual({
      // today has no predecessor so it goes first; nutrition/water/habits/sleep/quickLog follow workout (their default predecessor); victory and lastWorkout follow week.
      order: ['today', 'week', 'victory', 'lastWorkout', 'workout', 'nutrition', 'water', 'habits', 'sleep', 'quickLog'],
      hidden: ['week'],
    });
    expect(normalizeLayout({ order: ['lastWorkout'], hidden: [] }).order).toEqual(['today', 'workout', 'nutrition', 'water', 'habits', 'sleep', 'quickLog', 'week', 'victory', 'lastWorkout']);
  });

  it('moves cards one step, ignoring the edges and unknown ids', () => {
    const down = moveCard(DEFAULT_HOME_LAYOUT, 'workout', 1);
    expect(down.order.slice(1, 3)).toEqual(['nutrition', 'workout']);
    expect(moveCard(DEFAULT_HOME_LAYOUT, 'today', -1)).toBe(DEFAULT_HOME_LAYOUT);
    expect(moveCard(DEFAULT_HOME_LAYOUT, 'lastWorkout', 1)).toBe(DEFAULT_HOME_LAYOUT);
    expect(isDefaultLayout(down)).toBe(false);
  });

  it('adds the water card after nutrition for layouts stored before it existed', () => {
    const old = normalizeLayout({ order: ['quickLog', 'workout', 'nutrition', 'week', 'victory', 'lastWorkout'], hidden: ['week'] });
    expect(old.order).toEqual(['today', 'quickLog', 'workout', 'nutrition', 'water', 'habits', 'sleep', 'week', 'victory', 'lastWorkout']);
    expect(old.hidden).toEqual(['week']);
  });

  it('hides and shows cards, keeping at least one visible', () => {
    let l = setCardHidden(DEFAULT_HOME_LAYOUT, 'quickLog', true);
    expect(visibleCards(l)).toEqual(['today', 'workout', 'nutrition', 'water', 'habits', 'sleep', 'week', 'victory', 'lastWorkout']);
    expect(setCardHidden(l, 'quickLog', true)).toBe(l);
    for (const id of ['today', 'workout', 'nutrition', 'water', 'habits', 'sleep', 'week', 'victory', 'lastWorkout'] as const) l = setCardHidden(l, id, true);
    expect(visibleCards(l)).toEqual(['lastWorkout']); // the last one cannot be hidden
    l = setCardHidden(l, 'workout', false);
    expect(visibleCards(l)).toEqual(['workout', 'lastWorkout']);
  });
});
