/**
 * Power Level configuration (FITGYMNESS_MASTER §5.9). PROVISIONAL: every number here
 * waits for founder approval. Changing a value that changes the XP of past events
 * must bump POWER_ALGORITHM_VERSION.
 */
export const POWER_ALGORITHM_VERSION = 1;

export const POWER_XP = {
  /** A completed workout with at least one counted set. Only the first workout of a local day earns it. */
  workout: 20,
  /** A real personal record (never a first mark). One per exercise per workout. */
  record: 15,
  /** Most records that earn XP in a single workout (anti-farming). */
  maxRecordsPerWorkout: 5,
  /** Each achievement unlocked. */
  achievement: 50,
} as const;

/** XP to go from level n to n + 1 is `levelBase + levelStep × (n − 1)`. */
export const POWER_LEVELS = {
  levelBase: 100,
  levelStep: 50,
  maxLevel: 100,
} as const;
