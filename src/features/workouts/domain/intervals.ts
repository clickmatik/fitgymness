/**
 * Interval timer (Tabata, EMOM, custom work/rest) — session 84. Pure: the screen only passes
 * the elapsed time, so pausing and resuming are exact.
 */
export interface IntervalConfig {
  workSeconds: number;
  /** 0 = no rest between rounds (EMOM-style). */
  restSeconds: number;
  rounds: number;
  /** Countdown before the first round. */
  prepareSeconds: number;
}

export type IntervalPresetId = 'tabata' | 'emom' | 'custom';

export const INTERVAL_PRESETS: Record<IntervalPresetId, IntervalConfig> = {
  tabata: { workSeconds: 20, restSeconds: 10, rounds: 8, prepareSeconds: 10 },
  emom: { workSeconds: 60, restSeconds: 0, rounds: 10, prepareSeconds: 10 },
  custom: { workSeconds: 40, restSeconds: 20, rounds: 6, prepareSeconds: 10 },
};

export const INTERVAL_LIMITS = {
  workSeconds: { min: 5, max: 600 },
  restSeconds: { min: 0, max: 600 },
  rounds: { min: 1, max: 50 },
} as const;

export type IntervalPhase = 'prepare' | 'work' | 'rest' | 'done';

export interface IntervalState {
  phase: IntervalPhase;
  /** 1-based round (0 while preparing). */
  round: number;
  /** Whole seconds left in the current phase (rounded up). */
  secondsLeft: number;
  /** Whole seconds left in the whole session (rounded up). */
  totalLeft: number;
}

/** Whole session length: no rest after the last round. */
export function intervalTotalSeconds(c: IntervalConfig): number {
  return c.prepareSeconds + c.rounds * c.workSeconds + Math.max(0, c.rounds - 1) * c.restSeconds;
}

export function intervalAt(c: IntervalConfig, elapsedMs: number): IntervalState {
  const total = intervalTotalSeconds(c);
  const t = Math.max(0, elapsedMs) / 1000;
  const totalLeft = Math.max(0, Math.ceil(total - t));
  if (t >= total) return { phase: 'done', round: c.rounds, secondsLeft: 0, totalLeft: 0 };
  if (t < c.prepareSeconds) return { phase: 'prepare', round: 0, secondsLeft: Math.ceil(c.prepareSeconds - t), totalLeft };
  const inRounds = t - c.prepareSeconds;
  const cycle = c.workSeconds + c.restSeconds;
  const index = Math.min(c.rounds - 1, Math.floor(inRounds / cycle));
  const inCycle = inRounds - index * cycle;
  if (inCycle < c.workSeconds) return { phase: 'work', round: index + 1, secondsLeft: Math.ceil(c.workSeconds - inCycle), totalLeft };
  return { phase: 'rest', round: index + 1, secondsLeft: Math.ceil(cycle - inCycle), totalLeft };
}

/** Parses one field of the custom form; null when empty, not a whole number or out of range. */
export function parseIntervalField(text: string, field: keyof typeof INTERVAL_LIMITS): number | null {
  if (!/^\d+$/.test(text.trim())) return null;
  const n = Number(text.trim());
  const { min, max } = INTERVAL_LIMITS[field];
  return n >= min && n <= max ? n : null;
}
