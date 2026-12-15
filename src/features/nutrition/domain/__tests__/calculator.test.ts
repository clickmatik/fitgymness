import {
  bmi,
  calculateTargets,
  isScreenedOut,
  mifflinStJeor,
  progressTowards,
  validateCalculatorInput,
  type CalculatorInput,
} from '../calculator';

const man: CalculatorInput = { sex: 'male', age: 30, heightCm: 180, weightKg: 80, activity: 'moderate', goal: 'maintain', pace: 'gentle' };
const woman: CalculatorInput = { sex: 'female', age: 30, heightCm: 165, weightKg: 60, activity: 'sedentary', goal: 'maintain', pace: 'gentle' };

describe('Mifflin-St Jeor reference values', () => {
  it('matches hand-computed references', () => {
    // 10×80 + 6.25×180 − 5×30 + 5 = 1780
    expect(mifflinStJeor('male', 80, 180, 30)).toBe(1780);
    // 10×60 + 6.25×165 − 5×30 − 161 = 1320.25
    expect(mifflinStJeor('female', 60, 165, 30)).toBe(1320.25);
  });

  it('computes BMI', () => {
    expect(bmi(80, 180)).toBeCloseTo(24.69, 2);
  });
});

describe('calculateTargets', () => {
  it('maintenance for a moderately active man', () => {
    const r = calculateTargets(man)!;
    expect(r.bmr).toBe(1780);
    expect(r.tdee).toBe(2759); // 1780 × 1.55
    expect(r.kcal).toBe(2760);
    expect(r.proteinG).toBe(128); // 1.6 g/kg × 80
    expect(r.fatG).toBe(77); // 25 % of 2760 / 9
    expect(r.carbsG).toBe(389); // (2760 − 512 − 693) / 4
    expect(r.notes).toEqual([]);
    // Macros add back up to the energy target within rounding.
    expect(Math.abs(r.proteinG * 4 + r.carbsG * 4 + r.fatG * 9 - r.kcal)).toBeLessThanOrEqual(6);
  });

  it('applies a capped deficit and more protein when losing', () => {
    const r = calculateTargets({ ...man, goal: 'lose', pace: 'moderate' })!;
    expect(r.kcal).toBe(2210); // 2759 × 0.8 = 2207 → 2210
    expect(r.adjustmentKcal).toBe(-549);
    expect(r.proteinG).toBe(160);
  });

  it('never goes below max(BMR, sex floor) and never above maintenance', () => {
    const r = calculateTargets({ ...woman, goal: 'lose', pace: 'moderate' })!;
    // TDEE 1584 × 0.8 = 1267 < floor max(1320, 1200) → 1320
    expect(r.tdee).toBe(1584);
    expect(r.kcal).toBe(1320);
    expect(r.notes).toContain('floorApplied');
  });

  it('blocks a deficit when BMI is under 18.5', () => {
    const r = calculateTargets({ ...woman, weightKg: 48, goal: 'lose', pace: 'moderate' })!;
    expect(r.bmi).toBeLessThan(18.5);
    expect(r.notes).toContain('deficitBlockedLowBmi');
    expect(r.adjustmentKcal).toBe(0);
  });

  it('uses a reference weight for protein at high BMI', () => {
    const r = calculateTargets({ ...man, weightKg: 140 })!;
    // reference weight = 25 × 1.8² = 81 kg → 1.6 × 81 = 129.6 → 130
    expect(r.proteinG).toBe(130);
  });

  it('adds a small surplus when gaining', () => {
    const r = calculateTargets({ ...man, goal: 'gain', pace: 'moderate' })!;
    expect(r.kcal).toBe(3030); // 2759 × 1.1 = 3034.9
  });

  it('rejects out-of-range input', () => {
    expect(validateCalculatorInput({ ...man, age: 17, heightCm: 300, weightKg: 20 })).toEqual(['age', 'heightCm', 'weightKg']);
    expect(calculateTargets({ ...man, weightKg: Number.NaN })).toBeNull();
  });
});

describe('screening and progress', () => {
  it('screens out any risk answer', () => {
    expect(isScreenedOut({ pregnantOrBreastfeeding: false, eatingDisorderHistory: false, medicalCondition: false })).toBe(false);
    expect(isScreenedOut({ pregnantOrBreastfeeding: false, eatingDisorderHistory: true, medicalCondition: false })).toBe(true);
  });

  it('reports remaining and a capped fraction', () => {
    expect(progressTowards(1500, 2000)).toEqual({ consumed: 1500, target: 2000, remaining: 500, fraction: 0.75 });
    expect(progressTowards(2500, 2000)).toMatchObject({ remaining: -500, fraction: 1 });
    expect(progressTowards(10, 0).fraction).toBe(0);
  });
});
