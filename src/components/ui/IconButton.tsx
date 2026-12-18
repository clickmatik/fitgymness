import { type PressableProps } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';

export interface IconButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  icon: IconName;
  /** Required: icon-only controls must be labelled for screen readers. */
  accessibilityLabel: string;
  color?: string;
  filled?: boolean;
  size?: number;
}

export function IconButton({ icon, color, filled, size = 22, disabled, ...rest }: IconButtonProps) {
  const { colors, radii } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      hitSlop={6}
      disabled={disabled}
      scaleTo={0.92}
      style={({ pressed }) => ({
        width: touchTarget,
        height: touchTarget,
        borderRadius: radii.pill,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? colors.surfaceHighlight : filled ? colors.surfaceElevated : 'transparent',
        borderWidth: filled ? 1 : 0,
        borderColor: colors.border,
        opacity: disabled ? 0.4 : 1,
      })}
      {...rest}
    >
      <Icon name={icon} size={size} color={color} />
    </PressableScale>
  );
}
