import { View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { IconBadge } from './IconBadge';
import { PressableScale } from './PressableScale';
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

/** List row for navigating to a feature or showing a planned one. Group several inside `ListGroup`. */
export function FeatureRow({ icon, title, description, badge, onPress, accessibilityHint, accessibilityLabel }: FeatureRowProps) {
  const { colors, spacing } = useTheme();
  const content = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, opacity: onPress ? 1 : 0.72 }}>
      <IconBadge icon={icon} tone={onPress ? 'accent' : 'neutral'} />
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
      {onPress ? <Icon name="chevron-forward" size={18} color={colors.textTertiary} /> : null}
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
    <PressableScale accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title} accessibilityHint={accessibilityHint} onPress={onPress} scaleTo={0.985} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      {content}
    </PressableScale>
  );
}
