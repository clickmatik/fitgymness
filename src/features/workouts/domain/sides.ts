import type { SetSide } from './types';

/**
 * Unilateral work: each set may record the side it was done with. Adding a set
 * after a left set suggests the right one (and vice versa) so logging "left,
 * right, left, right" takes one tap per set. No side stays no side.
 */
export function nextSide(previous: SetSide | null | undefined): SetSide | null {
  if (previous === 'left') return 'right';
  if (previous === 'right') return 'left';
  return null;
}

/** Tapping the selected side clears it; tapping the other one selects it. */
export function toggleSide(current: SetSide | null, tapped: SetSide): SetSide | null {
  return current === tapped ? null : tapped;
}

/**
 * Per-side counts of completed sets, to warn when one side got less work.
 * Returns null when no set records a side.
 */
export function sideBalance(sets: readonly { side: SetSide | null; completed: boolean; setType: string }[]): { left: number; right: number } | null {
  const done = sets.filter((s) => s.completed && s.setType !== 'warmup' && s.side != null);
  if (done.length === 0) return null;
  return { left: done.filter((s) => s.side === 'left').length, right: done.filter((s) => s.side === 'right').length };
}
