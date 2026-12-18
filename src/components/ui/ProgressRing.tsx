import { useEffect, type ReactNode } from 'react';
import { Animated, Easing, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { useAnimatedValue } from '@/lib/useAnimatedValue';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useTheme } from '@/theme/ThemeProvider';
import { motion } from '@/theme/tokens';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export interface ProgressRingProps {
  /** 0..1 (values above 1 show a full ring). */
  fraction: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  /** Spoken description, e.g. "Energía: 1200 de 2000 kcal". */
  accessibilityLabel: string;
  children?: ReactNode;
}

/** Circular progress (Apple-style ring) that fills with a short ease-out. Decorative content goes inside. */
export function ProgressRing({ fraction, size = 120, strokeWidth = 12, color, trackColor, accessibilityLabel, children }: ProgressRingProps) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(1, Number.isFinite(fraction) ? fraction : 0));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = useAnimatedValue(reduced ? clamped : 0);

  useEffect(() => {
    if (reduced) {
      progress.setValue(clamped);
      return;
    }
    Animated.timing(progress, { toValue: clamped, duration: motion.progress, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [clamped, reduced, progress]);

  const dashOffset = progress.interpolate({ inputRange: [0, 1], outputRange: [circumference, 0] });
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped * 100)}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
    >
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={trackColor ?? colors.surfaceElevated} strokeWidth={strokeWidth} fill="none" />
        {clamped > 0 ? (
          <AnimatedCircle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={color ?? colors.progress}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={dashOffset}
          />
        ) : null}
      </Svg>
      {children}
    </View>
  );
}
