import { useState, type ReactNode } from 'react';
import { Animated, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { useAnimatedValue } from '@/lib/useAnimatedValue';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { motion } from '@/theme/tokens';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface PressableScaleProps extends Omit<PressableProps, 'style' | 'children'> {
  style?: StyleProp<ViewStyle> | ((state: { pressed: boolean }) => StyleProp<ViewStyle>);
  children?: ReactNode | ((state: { pressed: boolean }) => ReactNode);
  /** Scale while pressed (default from motion tokens). */
  scaleTo?: number;
}

/**
 * Pressable with a short spring "push" on press. Layout styles (flex, width,
 * margins) apply to the pressable itself. No movement when the OS asks for
 * reduced motion.
 */
export function PressableScale({ style, scaleTo = motion.pressScale, onPressIn, onPressOut, disabled, children, ...rest }: PressableScaleProps) {
  const scale = useAnimatedValue(1);
  const reduced = useReducedMotion();
  const [pressed, setPressed] = useState(false);
  const animate = (to: number) => {
    if (reduced) return;
    Animated.spring(scale, { toValue: to, useNativeDriver: true, speed: 40, bounciness: to === 1 ? 6 : 0 }).start();
  };
  const resolved = typeof style === 'function' ? style({ pressed }) : style;
  return (
    <AnimatedPressable
      disabled={disabled}
      onPressIn={(e) => {
        setPressed(true);
        animate(scaleTo);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        setPressed(false);
        animate(1);
        onPressOut?.(e);
      }}
      style={[resolved, { transform: [{ scale }] }]}
      {...rest}
    >
      {typeof children === 'function' ? children({ pressed }) : children}
    </AnimatedPressable>
  );
}
