import { useEffect } from 'react';
import { Animated, View, type DimensionValue } from 'react-native';

import { useAnimatedValue } from '@/lib/useAnimatedValue';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useTheme } from '@/theme/ThemeProvider';

/** Placeholder block that pulses softly while real data loads. Never stands in for missing data. */
export function Skeleton({ width = '100%', height = 16, radius }: { width?: DimensionValue; height?: number; radius?: number }) {
  const { colors, radii } = useTheme();
  const reduced = useReducedMotion();
  const opacity = useAnimatedValue(0.6);
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduced, opacity]);
  return <Animated.View style={{ width, height, borderRadius: radius ?? radii.sm, backgroundColor: colors.skeleton, opacity }} />;
}

/** A card-shaped skeleton (title line + two content lines). */
export function SkeletonCard({ lines = 2 }: { lines?: number }) {
  const { colors, radii, spacing } = useTheme();
  return (
    <View
      accessibilityLabel="…"
      style={{ backgroundColor: colors.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, gap: spacing.md }}
    >
      <Skeleton width="35%" height={12} />
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} width={i === lines - 1 ? '60%' : '100%'} height={18} />
      ))}
    </View>
  );
}
