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

/**
 * Day streak (founder decisions 2026-12-19: a streak of days that keeps adding up and respects rest).
 * PROVISIONAL values. Rest days count as streak days as long as the rest in a row stays within
 * what the user's weekly goal implies; extra rest days saved from training cover longer breaks.
 */
export const DAY_STREAK = {
  /** Goal used when the profile has no "días por semana". */
  defaultGoal: 3,
  /** One extra rest day saved for every this many training days. */
  earnRestEvery: 7,
  maxSavedRest: 3,
  /** Everyone starts with one saved rest day. */
  startingSavedRest: 1,
} as const;
