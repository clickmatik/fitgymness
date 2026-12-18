import { colors, fontFamilies, fontFor, typography, variantRole } from '../tokens';

describe('fontFor', () => {
  it('picks the exact weight when it is loaded', () => {
    expect(fontFor('text', '600')).toBe('Inter_600SemiBold');
    expect(fontFor('display', 800)).toBe('BarlowSemiCondensed_800ExtraBold');
  });

  it('falls back to the nearest loaded weight', () => {
    expect(fontFor('display', '400')).toBe('BarlowSemiCondensed_500Medium');
    expect(fontFor('text', '900')).toBe('Inter_800ExtraBold');
    expect(fontFor('text', 'bold')).toBe('Inter_700Bold');
    expect(fontFor('text', undefined)).toBe('Inter_400Regular');
  });
});

describe('typography tokens', () => {
  it('uses a loaded family that matches each variant role', () => {
    for (const [name, style] of Object.entries(typography)) {
      const role = variantRole[name as keyof typeof typography];
      expect(Object.values(fontFamilies[role])).toContain(style.fontFamily);
    }
  });
});

describe('color tokens', () => {
  it('defines the same keys in both schemes', () => {
    expect(Object.keys(colors.light).sort()).toEqual(Object.keys(colors.dark).sort());
  });
});
