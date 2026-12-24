import { getExercise, libraryExercises } from '@/features/exercises/domain/catalog';
import type { Equipment } from '@/features/exercises/domain/types';

import { canSwap, swapOptions } from '../swap';

const legPress = getExercise('leg_press')!;

describe('swap', () => {
  it('is allowed only before any set is done', () => {
    expect(canSwap({ sets: [] })).toBe(true);
    expect(canSwap({ sets: [{ completed: false } as never] })).toBe(true);
    expect(canSwap({ sets: [{ completed: false } as never, { completed: true } as never] })).toBe(false);
  });

  it('offers like-for-like exercises and flags equipment, tracking and avoided ones', () => {
    const all = swapOptions(legPress, libraryExercises(), null, new Set(), false);
    expect(all.length).toBeGreaterThan(0);
    expect(all.every((o) => o.exercise.primaryMuscles.includes(legPress.primaryMuscles[0]!) && o.exercise.movement === legPress.movement)).toBe(true);
    expect(all.every((o) => o.fitsMyEquipment)).toBe(true);

    const mine = new Set<Equipment>(['dumbbell', 'bodyweight', 'none']);
    const onlyMine = swapOptions(legPress, libraryExercises(), mine, new Set(), true);
    expect(onlyMine.every((o) => mine.has(o.exercise.equipment))).toBe(true);
    const flagged = swapOptions(legPress, libraryExercises(), mine, new Set(), false);
    expect(flagged.some((o) => !o.fitsMyEquipment)).toBe(true);

    const first = all[0]!.exercise.id;
    const withAvoided = swapOptions(legPress, libraryExercises(), null, new Set([first]), false);
    expect(withAvoided.at(-1)).toMatchObject({ avoided: true, exercise: { id: first } });
  });
});
