import { useEffect } from 'react';
import { Animated, Easing, View } from 'react-native';

import { useAnimatedValue } from '@/lib/useAnimatedValue';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useTheme } from '@/theme/ThemeProvider';
import { motion } from '@/theme/tokens';

/** Linear progress that fills with a short ease-out. `fraction` 0..1. */
export function ProgressBar({ fraction, color, height = 8, accessibilityLabel }: { fraction: number; color?: string; height?: number; accessibilityLabel: string }) {
  const { colors, radii } = useTheme();
  const reduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(1, Number.isFinite(fraction) ? fraction : 0));
  const value = useAnimatedValue(reduced ? clamped : 0);
  useEffect(() => {
    if (reduced) {
      value.setValue(clamped);
      return;
    }
    Animated.timing(value, { toValue: clamped, duration: motion.progress, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [clamped, reduced, value]);
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped * 100)}
      style={{ height, borderRadius: radii.pill, backgroundColor: colors.surfaceElevated, overflow: 'hidden' }}
    >
      <Animated.View
        style={{
          width: value.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
          height: '100%',
          borderRadius: radii.pill,
          backgroundColor: color ?? colors.progress,
        }}
      />
    </View>
  );
}
