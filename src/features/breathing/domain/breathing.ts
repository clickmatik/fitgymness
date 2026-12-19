/**
 * Guided breathing (FITGYMNESS_MASTER §5.11). Pure and deterministic: given a pattern and the
 * time since start, which phase you are in and how long it lasts. A relaxation aid only,
 * never a treatment.
 */
export type BreathPhase = 'inhale' | 'hold' | 'exhale' | 'holdOut';

export const BREATHING_PATTERNS = {
  /** Box breathing: 4 in, 4 hold, 4 out, 4 hold. */
  box: [
    ['inhale', 4],
    ['hold', 4],
    ['exhale', 4],
    ['holdOut', 4],
  ],
  /** Calm: 4 in, 6 out (longer exhale). */
  calm: [
    ['inhale', 4],
    ['exhale', 6],
  ],
  /** 4-7-8: 4 in, 7 hold, 8 out. */
  relax: [
    ['inhale', 4],
    ['hold', 7],
    ['exhale', 8],
  ],
} as const satisfies Record<string, readonly (readonly [BreathPhase, number])[]>;

export type BreathingPatternId = keyof typeof BREATHING_PATTERNS;
export const BREATHING_MINUTES = [1, 3, 5] as const;

export function cycleSeconds(id: BreathingPatternId): number {
  return BREATHING_PATTERNS[id].reduce((s, [, sec]) => s + sec, 0);
}

export interface BreathState {
  phase: BreathPhase;
  /** Whole seconds left in this phase (at least 1 while it runs). */
  secondsLeft: number;
  /** 0..1 progress inside the phase. */
  phaseProgress: number;
  /** Completed cycles so far. */
  cycles: number;
  done: boolean;
}

/**
 * Where you are after `elapsedMs`. The session ends at the first cycle boundary at or after
 * `minutes` (so it never stops mid-breath).
 */
export function breathAt(id: BreathingPatternId, minutes: number, elapsedMs: number): BreathState {
  const pattern = BREATHING_PATTERNS[id];
  const cycle = cycleSeconds(id);
  const totalCycles = Math.max(1, Math.ceil((minutes * 60) / cycle));
  const t = Math.max(0, elapsedMs) / 1000;
  if (t >= totalCycles * cycle) {
    const [lastPhase] = pattern[pattern.length - 1] as readonly [BreathPhase, number];
    return { phase: lastPhase, secondsLeft: 0, phaseProgress: 1, cycles: totalCycles, done: true };
  }
  const cycles = Math.floor(t / cycle);
  let inCycle = t - cycles * cycle;
  for (const [phase, sec] of pattern) {
    if (inCycle < sec) return { phase, secondsLeft: Math.max(1, Math.ceil(sec - inCycle)), phaseProgress: inCycle / sec, cycles, done: false };
    inCycle -= sec;
  }
  // Floating-point edge: treat as the start of the next cycle.
  const [first, sec] = pattern[0] as readonly [BreathPhase, number];
  return { phase: first, secondsLeft: sec, phaseProgress: 0, cycles: cycles + 1, done: false };
}

/** Total length in seconds of a session (whole cycles). */
export function sessionSeconds(id: BreathingPatternId, minutes: number): number {
  const cycle = cycleSeconds(id);
  return Math.max(1, Math.ceil((minutes * 60) / cycle)) * cycle;
}
