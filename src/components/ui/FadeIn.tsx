import { useEffect, type ReactNode } from 'react';
import { Animated, type ViewStyle } from 'react-native';

import { useAnimatedValue } from '@/lib/useAnimatedValue';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { motion } from '@/theme/tokens';

/** Fades and lifts its content in once on mount (staggered with `delay`). Static under reduced motion. */
export function FadeIn({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: ViewStyle }) {
  const reduced = useReducedMotion();
  const value = useAnimatedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) {
      value.setValue(1);
      return;
    }
    Animated.timing(value, { toValue: 1, duration: motion.slow, delay, useNativeDriver: true }).start();
  }, [reduced, value, delay]);
  return (
    <Animated.View style={[style, { opacity: value, transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/** Springs its content in from slightly smaller (for a completion badge). Static under reduced motion. */
export function PopIn({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  const reduced = useReducedMotion();
  const value = useAnimatedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) {
      value.setValue(1);
      return;
    }
    Animated.spring(value, { toValue: 1, delay, useNativeDriver: true, speed: 12, bounciness: 12 }).start();
  }, [reduced, value, delay]);
  return (
    <Animated.View style={{ opacity: value, transform: [{ scale: value.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }}>{children}</Animated.View>
  );
}
