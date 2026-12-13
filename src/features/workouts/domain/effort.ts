/**
 * Per-set effort logging. Users pick ONE scale in settings:
 * RIR (reps in reserve, 0–5+) or RPE (rate of perceived exertion, 6–10).
 * Only the value the user entered is stored; we never convert between scales.
 */
export type EffortScale = 'off' | 'rir' | 'rpe';

export const RIR_OPTIONS = [0, 1, 2, 3, 4, 5] as const;
export const RPE_OPTIONS = [6, 7, 8, 9, 10] as const;

export function effortOptions(scale: EffortScale): readonly number[] {
  if (scale === 'rir') return RIR_OPTIONS;
  if (scale === 'rpe') return RPE_OPTIONS;
  return [];
}

export function currentEffort(scale: EffortScale, set: { rir: number | null; rpe: number | null }): number | null {
  if (scale === 'rir') return set.rir;
  if (scale === 'rpe') return set.rpe;
  return null;
}

/** Patch for tapping an option: selects it, or clears it when tapped again. */
export function effortPatch(
  scale: EffortScale,
  value: number,
  set: { rir: number | null; rpe: number | null },
): { rir?: number | null; rpe?: number | null } {
  if (scale === 'off') return {};
  const next = currentEffort(scale, set) === value ? null : value;
  return scale === 'rir' ? { rir: next } : { rpe: next };
}
