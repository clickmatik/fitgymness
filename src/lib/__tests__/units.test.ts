import { formatLength, formatLengthInput, formatWeight, formatWeightInput, fromCm, fromKg, kgToLb, lbToKg, parseDecimalInput, toCm, toKg } from '../units';

describe('units', () => {
  it('converts kg <-> lb with the exact factor', () => {
    expect(lbToKg(1)).toBeCloseTo(0.45359237, 10);
    expect(kgToLb(100)).toBeCloseTo(220.462262, 5);
    expect(toKg(fromKg(82.5, 'lb'), 'lb')).toBeCloseTo(82.5, 10);
  });

  it('round-trips a typed lb value for display without drift', () => {
    expect(formatWeight(toKg(225, 'lb'), 'lb')).toBe('225');
    expect(formatWeight(toKg(135.5, 'lb'), 'lb')).toBe('135.5');
  });

  it('formats kg with at most one decimal', () => {
    expect(formatWeight(100, 'kg')).toBe('100');
    expect(formatWeight(82.5, 'kg')).toBe('82.5');
    expect(formatWeight(82.54, 'kg')).toBe('82.5');
  });

  it('parses comma and dot decimals, rejects garbage and negatives', () => {
    expect(parseDecimalInput('82,5')).toBe(82.5);
    expect(parseDecimalInput(' 82.5 ')).toBe(82.5);
    expect(parseDecimalInput('82,')).toBe(82);
    expect(parseDecimalInput('')).toBeNull();
    expect(parseDecimalInput('abc')).toBeNull();
    expect(parseDecimalInput('-5')).toBeNull();
    expect(parseDecimalInput('1.2.3')).toBeNull();
  });
});

describe('localized weights', () => {
  it('uses the language decimal separator and grouping for display', () => {
    expect(formatWeight(82.5, 'kg', 'es')).toBe('82,5');
    expect(formatWeight(82.5, 'kg', 'en')).toBe('82.5');
    expect(formatWeight(100, 'kg', 'es')).toBe('100');
    expect(formatWeight(12800, 'kg', 'es')).toBe('12.800');
    expect(formatWeight(12800, 'kg', 'en')).toBe('12,800');
    expect(formatWeight(toKg(135.5, 'lb'), 'lb', 'es')).toBe('135,5');
    expect(formatWeight(-0.01, 'kg', 'es')).toBe('0');
  });

  it('never groups input values, so they parse back to the same number', () => {
    for (const kg of [82.5, 1280.5, 12800, 0]) {
      const es = formatWeightInput(kg, 'kg', 'es');
      expect(es).not.toMatch(/\./);
      expect(parseDecimalInput(es)).toBe(kg);
      expect(parseDecimalInput(formatWeightInput(kg, 'kg', 'en'))).toBe(kg);
    }
    expect(formatWeightInput(1280.5, 'kg', 'es')).toBe('1280,5');
  });
});


describe('length units', () => {
  it('converts between cm and inches', () => {
    expect(toCm(10, 'in')).toBeCloseTo(25.4);
    expect(fromCm(25.4, 'in')).toBeCloseTo(10);
    expect(fromCm(80, 'cm')).toBe(80);
  });

  it('formats with 1 decimal and keeps a 1-decimal inch value after rounding to 0,1 cm', () => {
    expect(formatLength(82.6, 'in', 'es')).toBe('32,5');
    expect(formatLength(84.5, 'cm', 'es')).toBe('84,5');
    for (let tenths = 40; tenths <= 1180; tenths++) {
      const typed = tenths / 10;
      const storedCm = Math.round(toCm(typed, 'in') * 10) / 10;
      expect(Number(formatLengthInput(storedCm, 'in', 'en'))).toBe(typed);
    }
  });
});
