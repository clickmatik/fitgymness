/**
 * "Hoy" summary on Home: one tile per goal the user has, built only from real
 * logs. A tile without a goal shows the logged value and no progress (never an
 * invented target). Pure and deterministic.
 */
export interface GoalTile {
  /** Logged amount (kcal, ml, sessions, habits done). */
  value: number;
  /** The user's own target, or null when none is set. */
  target: number | null;
  /** 0..1 progress towards the target; null without a target. */
  fraction: number | null;
  reached: boolean;
}

export function goalTile(value: number, target: number | null | undefined): GoalTile {
  const safeValue = Number.isFinite(value) && value > 0 ? value : 0;
  if (target == null || !Number.isFinite(target) || target <= 0) {
    return { value: safeValue, target: null, fraction: null, reached: false };
  }
  return { value: safeValue, target, fraction: Math.min(1, safeValue / target), reached: safeValue >= target };
}

export interface TodaySummaryInput {
  /** Kcal logged today; null when wellbeing mode hides numbers. */
  kcal: number | null;
  kcalTarget: number | null;
  waterMl: number;
  waterGoalMl: number | null;
  /** Completed workouts in the last 7 days. */
  sessionsThisWeek: number;
  /** Training days per week from the profile. */
  weeklyDays: number | null;
  habitsDone: number;
  /** Habits due today (0 = the user has none for today). */
  habitsDue: number;
}

export interface TodaySummary {
  energy: GoalTile | null;
  water: GoalTile;
  training: GoalTile;
  habits: GoalTile | null;
  /** How many tiles with a goal are complete, out of how many have a goal. */
  goalsReached: number;
  goalsWithTarget: number;
}

export function todaySummary(input: TodaySummaryInput): TodaySummary {
  const energy = input.kcal == null ? null : goalTile(input.kcal, input.kcalTarget);
  const water = goalTile(input.waterMl, input.waterGoalMl);
  const training = goalTile(input.sessionsThisWeek, input.weeklyDays);
  const habits = input.habitsDue > 0 ? goalTile(input.habitsDone, input.habitsDue) : null;
  const tiles = [energy, water, training, habits].filter((t): t is GoalTile => t != null && t.target != null);
  return {
    energy,
    water,
    training,
    habits,
    goalsReached: tiles.filter((t) => t.reached).length,
    goalsWithTarget: tiles.length,
  };
}
