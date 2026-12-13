import { formatWeight, fromKg, kgToLb, lbToKg, parseDecimalInput, toKg } from '../units';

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
