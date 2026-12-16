/**
 * Nutrition calculator data ⇄ server row (`nutrition_goals`). Pure. Synced only with the
 * separate 'body_metrics_sync' consent. Values from the server are re-validated with the
 * same limits as the app; anything out of range becomes "not set".
 */
import { ACTIVITY_LEVELS, INPUT_LIMITS, type ActivityLevel, type BiologicalSex, type GoalPace, type WeightGoal } from './calculator';

export const TARGET_LIMITS = { kcal: [800, 6000], proteinG: [0, 500], carbsG: [0, 1000], fatG: [0, 400] } as const;

export interface GoalsInputs {
  sex: BiologicalSex | null;
  heightCm: number | null;
  weightKg: number | null;
  activity: ActivityLevel | null;
  goal: WeightGoal;
  pace: GoalPace;
}

export interface GoalsTargets {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  method: 'mifflin_st_jeor' | 'manual';
  setAt: string;
}

export interface GoalsSnapshot {
  inputs: GoalsInputs;
  screening: 'clear' | 'referred' | null;
  targets: GoalsTargets | null;
}

export interface RemoteNutritionGoalsRow {
  sex: string | null;
  height_cm: number | string | null;
  weight_kg: number | string | null;
  activity: string | null;
  goal: string | null;
  pace: string | null;
  screening: string | null;
  target_kcal: number | null;
  target_protein_g: number | null;
  target_carbs_g: number | null;
  target_fat_g: number | null;
  target_method: string | null;
  targets_set_at: string | null;
  updated_at: string;
}

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};
const inRange = (v: unknown, [min, max]: readonly [number, number]): number | null => {
  const n = num(v);
  return n != null && n >= min && n <= max ? n : null;
};
const oneOf = <T extends string>(allowed: readonly T[], v: unknown): T | null =>
  typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : null;

/** Local snapshot → row values (no user_id / updated_at). A referral never carries targets. */
export function goalsToRemote(s: GoalsSnapshot): Omit<RemoteNutritionGoalsRow, 'updated_at'> {
  const t = s.screening === 'referred' ? null : s.targets;
  const round = (v: number | null, d: number) => (v == null ? null : Math.round(v * 10 ** d) / 10 ** d);
  return {
    sex: s.inputs.sex,
    height_cm: round(inRange(s.inputs.heightCm, INPUT_LIMITS.heightCm), 1),
    weight_kg: round(inRange(s.inputs.weightKg, INPUT_LIMITS.weightKg), 2),
    activity: s.inputs.activity,
    goal: s.inputs.goal,
    pace: s.inputs.pace,
    screening: s.screening,
    target_kcal: t ? Math.round(t.kcal) : null,
    target_protein_g: t ? Math.round(t.proteinG) : null,
    target_carbs_g: t ? Math.round(t.carbsG) : null,
    target_fat_g: t ? Math.round(t.fatG) : null,
    target_method: t ? t.method : null,
    targets_set_at: t ? t.setAt : null,
  };
}

/** Server row → local snapshot, keeping only valid values; targets only when complete. */
export function goalsFromRemote(row: RemoteNutritionGoalsRow): GoalsSnapshot {
  const screening = oneOf(['clear', 'referred'] as const, row.screening);
  const kcal = inRange(row.target_kcal, TARGET_LIMITS.kcal);
  const proteinG = inRange(row.target_protein_g, TARGET_LIMITS.proteinG);
  const carbsG = inRange(row.target_carbs_g, TARGET_LIMITS.carbsG);
  const fatG = inRange(row.target_fat_g, TARGET_LIMITS.fatG);
  const method = oneOf(['mifflin_st_jeor', 'manual'] as const, row.target_method);
  const setAtMs = row.targets_set_at ? Date.parse(row.targets_set_at) : NaN;
  const complete = kcal != null && proteinG != null && carbsG != null && fatG != null && method != null && screening !== 'referred';
  return {
    inputs: {
      sex: oneOf(['male', 'female'] as const, row.sex),
      heightCm: inRange(row.height_cm, INPUT_LIMITS.heightCm),
      weightKg: inRange(row.weight_kg, INPUT_LIMITS.weightKg),
      activity: oneOf(ACTIVITY_LEVELS, row.activity),
      goal: oneOf(['lose', 'maintain', 'gain'] as const, row.goal) ?? 'maintain',
      pace: oneOf(['gentle', 'moderate'] as const, row.pace) ?? 'gentle',
    },
    screening,
    targets: complete
      ? { kcal: Math.round(kcal), proteinG: Math.round(proteinG), carbsG: Math.round(carbsG), fatG: Math.round(fatG), method, setAt: new Date(Number.isNaN(setAtMs) ? Date.parse(row.updated_at) : setAtMs).toISOString() }
      : null,
  };
}

/** True when the snapshot holds anything worth uploading. */
export function hasGoalsData(s: GoalsSnapshot): boolean {
  const i = s.inputs;
  return i.sex != null || i.heightCm != null || i.weightKg != null || i.activity != null || s.screening != null || s.targets != null;
}
