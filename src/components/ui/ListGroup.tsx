import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

/**
 * A card holding a list of rows (FeatureRow etc.) separated by hairlines,
 * like a settings group. Falsy children are skipped.
 */
export function ListGroup({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const { colors, radii, spacing, shadows } = useTheme();
  const items = Children.toArray(children).filter(isValidElement);
  return (
    <View style={[{ backgroundColor: colors.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.lg, boxShadow: shadows.card }, style]}>
      {items.map((child, i) => (
        <Fragment key={child.key ?? i}>
          {i > 0 ? <View style={{ height: 1, backgroundColor: colors.border, marginLeft: 52 }} /> : null}
          {child}
        </Fragment>
      ))}
    </View>
  );
}
