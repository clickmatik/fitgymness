/**
 * Nutrition calculator (FITGYMNESS_MASTER §5.4). Pure and deterministic.
 * BMR: Mifflin-St Jeor (1990). TDEE: BMR × standard activity factor.
 * Safety: no deficit beyond 20 %, never below max(BMR, sex floor), no deficit
 * with a BMI under 18.5, and no automated targets for screened-out users.
 * Values are population estimates, not medical advice.
 */

export type BiologicalSex = 'male' | 'female';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
export type WeightGoal = 'lose' | 'maintain' | 'gain';
export type GoalPace = 'gentle' | 'moderate';

export const ACTIVITY_LEVELS: readonly ActivityLevel[] = ['sedentary', 'light', 'moderate', 'active', 'very_active'];
export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

/** Energy adjustment vs. TDEE. Deliberately capped: no aggressive options exist. */
export const GOAL_ADJUSTMENT: Record<WeightGoal, Record<GoalPace, number>> = {
  lose: { gentle: -0.1, moderate: -0.2 },
  maintain: { gentle: 0, moderate: 0 },
  gain: { gentle: 0.05, moderate: 0.1 },
};

/** Commonly used minimum intakes without medical supervision. */
export const KCAL_FLOOR: Record<BiologicalSex, number> = { male: 1500, female: 1200 };

/** Protein g/kg by goal (higher in a deficit to help preserve muscle). */
export const PROTEIN_G_PER_KG: Record<WeightGoal, number> = { lose: 2.0, maintain: 1.6, gain: 1.8 };
export const FAT_ENERGY_SHARE = 0.25;
export const FAT_MIN_G_PER_KG = 0.6;

export const INPUT_LIMITS = {
  age: [18, 110],
  heightCm: [120, 230],
  weightKg: [35, 300],
} as const;

export interface CalculatorInput {
  sex: BiologicalSex;
  age: number;
  heightCm: number;
  weightKg: number;
  activity: ActivityLevel;
  goal: WeightGoal;
  pace: GoalPace;
}

export type InputError = 'age' | 'heightCm' | 'weightKg';

export function validateCalculatorInput(i: CalculatorInput): InputError[] {
  const errors: InputError[] = [];
  for (const k of ['age', 'heightCm', 'weightKg'] as const) {
    const [min, max] = INPUT_LIMITS[k];
    const v = i[k];
    if (!Number.isFinite(v) || v < min || v > max) errors.push(k);
  }
  return errors;
}

export function mifflinStJeor(sex: BiologicalSex, weightKg: number, heightCm: number, age: number): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161);
}

export function bmi(weightKg: number, heightCm: number): number {
  const m = heightCm / 100;
  return weightKg / (m * m);
}

export type TargetNote = 'floorApplied' | 'deficitBlockedLowBmi' | 'carbsAtMinimum';

export interface CalculatorResult {
  method: 'mifflin_st_jeor';
  bmr: number;
  tdee: number;
  bmi: number;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  /** Signed kcal difference vs. TDEE actually applied. */
  adjustmentKcal: number;
  notes: TargetNote[];
}

const roundTo = (n: number, step: number) => Math.round(n / step) * step;

/** Returns null when the input is out of range (see validateCalculatorInput). */
export function calculateTargets(input: CalculatorInput): CalculatorResult | null {
  if (validateCalculatorInput(input).length > 0) return null;
  const notes: TargetNote[] = [];
  const bmr = mifflinStJeor(input.sex, input.weightKg, input.heightCm, input.age);
  const tdee = bmr * ACTIVITY_FACTORS[input.activity];
  const bodyMassIndex = bmi(input.weightKg, input.heightCm);

  let goal = input.goal;
  if (goal === 'lose' && bodyMassIndex < 18.5) {
    goal = 'maintain';
    notes.push('deficitBlockedLowBmi');
  }
  let kcal = tdee * (1 + GOAL_ADJUSTMENT[goal][input.pace]);
  const floor = Math.max(bmr, KCAL_FLOOR[input.sex]);
  if (goal === 'lose' && kcal < floor) {
    kcal = Math.min(floor, tdee); // never above maintenance because of the floor
    notes.push('floorApplied');
  }
  kcal = roundTo(kcal, 10);

  // Protein on a reference weight (BMI 25) for higher BMIs, so targets stay sensible.
  const refWeight = Math.min(input.weightKg, 25 * (input.heightCm / 100) ** 2);
  const proteinG = Math.round(PROTEIN_G_PER_KG[goal] * refWeight);
  let fatG = Math.round(Math.max((kcal * FAT_ENERGY_SHARE) / 9, FAT_MIN_G_PER_KG * refWeight));
  let carbsG = Math.round((kcal - proteinG * 4 - fatG * 9) / 4);
  if (carbsG < 50) {
    // Rebalance: keep at least 50 g carbs by trimming fat toward its minimum.
    const minFat = Math.round(FAT_MIN_G_PER_KG * refWeight);
    fatG = Math.max(minFat, Math.round((kcal - proteinG * 4 - 50 * 4) / 9));
    carbsG = Math.max(0, Math.round((kcal - proteinG * 4 - fatG * 9) / 4));
    notes.push('carbsAtMinimum');
  }

  return {
    method: 'mifflin_st_jeor',
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    bmi: Math.round(bodyMassIndex * 10) / 10,
    kcal,
    proteinG,
    carbsG,
    fatG,
    adjustmentKcal: Math.round(kcal - tdee) || 0, // avoid -0
    notes,
  };
}

/** Safety screening. Any "yes" means no automated targets (referral copy instead). */
export interface Screening {
  pregnantOrBreastfeeding: boolean;
  eatingDisorderHistory: boolean;
  medicalCondition: boolean;
}

export function isScreenedOut(s: Screening): boolean {
  return s.pregnantOrBreastfeeding || s.eatingDisorderHistory || s.medicalCondition;
}

export interface TargetProgress {
  consumed: number;
  target: number;
  remaining: number;
  /** 0..1 for a progress bar (capped at 1). */
  fraction: number;
}

export function progressTowards(consumed: number, target: number): TargetProgress {
  const remaining = Math.round((target - consumed) * 10) / 10;
  return { consumed, target, remaining, fraction: target > 0 ? Math.min(1, Math.max(0, consumed / target)) : 0 };
}
