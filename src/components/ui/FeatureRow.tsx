import { Pressable, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { StatusBadge, type BadgeKind } from './StatusBadge';

export interface FeatureRowProps {
  icon: IconName;
  title: string;
  description?: string;
  badge?: { kind: BadgeKind; label: string };
  onPress?: () => void;
  accessibilityHint?: string;
  /** Defaults to the title; pass one when the description carries information too. */
  accessibilityLabel?: string;
}

/** List row for navigating to a feature or showing a planned one. */
export function FeatureRow({ icon, title, description, badge, onPress, accessibilityHint, accessibilityLabel }: FeatureRowProps) {
  const { colors, spacing, radii } = useTheme();
  const content = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md }}>
      <View style={{ width: 44, height: 44, borderRadius: radii.md, backgroundColor: colors.surfaceElevated, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={22} color={onPress ? colors.accentText : colors.textSecondary} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}>
          <AppText variant="bodyStrong">{title}</AppText>
          {badge ? <StatusBadge kind={badge.kind} label={badge.label} /> : null}
        </View>
        {description ? (
          <AppText variant="caption" tone="secondary">
            {description}
          </AppText>
        ) : null}
      </View>
      {onPress ? <Icon name="chevron-forward" size={18} color={colors.textSecondary} /> : null}
    </View>
  );
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={[title, badge?.label, description].filter(Boolean).join('. ')}>
        {content}
      </View>
    );
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title} accessibilityHint={accessibilityHint} onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      {content}
    </Pressable>
  );
}
