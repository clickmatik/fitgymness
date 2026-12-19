import { forwardRef } from 'react';
import { View, type ViewInstance } from 'react-native';

import { AppText, Icon, IconBadge, type IconName } from '@/components/ui';
import { SLOGAN } from '@/content/phrases';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';

export interface ShareCardProps {
  icon: IconName;
  eyebrow: string;
  title: string;
  subtitle?: string;
  stats: { label: string; value: string }[];
  /** Small line above the brand footer (e.g. level and streak). */
  footnote?: string;
}

/** Width of the card on screen; the image keeps this 4:5 shape (good for Instagram). */
export const SHARE_CARD_WIDTH = 320;

function CardBody({ icon, eyebrow, title, subtitle, stats, footnote }: ShareCardProps) {
  const { colors, spacing, radii } = useTheme();
  return (
    <View
      style={{
        width: SHARE_CARD_WIDTH,
        height: SHARE_CARD_WIDTH * 1.25,
        backgroundColor: colors.background,
        borderRadius: radii.lg,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        padding: spacing.xl,
        justifyContent: 'space-between',
        overflow: 'hidden',
      }}
    >
      <View style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <IconBadge icon={icon} tone="solid" size={44} />
          <AppText variant="overline" tone="accent" uppercase style={{ flex: 1 }}>
            {eyebrow}
          </AppText>
        </View>
        <AppText variant="display" numberOfLines={3}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="body" tone="secondary" numberOfLines={3}>
            {subtitle}
          </AppText>
        ) : null}
      </View>

      {stats.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.md }}>
          {stats.map((s) => (
            <View key={s.label} style={{ width: '50%', gap: 2 }}>
              <AppText variant="title" tabular>
                {s.value}
              </AppText>
              <AppText variant="caption" tone="secondary">
                {s.label}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}

      <View style={{ gap: spacing.sm }}>
        {footnote ? (
          <AppText variant="caption" tone="secondary">
            {footnote}
          </AppText>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.sm }}>
          <Icon name="barbell" size={16} color={colors.accent} />
          <AppText variant="bodyStrong" style={{ flex: 1 }}>
            Fitgymness
          </AppText>
          <AppText variant="overline" tone="accent">
            {SLOGAN}
          </AppText>
        </View>
      </View>
    </View>
  );
}

/** The image people share. Always the dark brand look, whatever the app theme. */
export const ShareCard = forwardRef<ViewInstance, ShareCardProps>(function ShareCard(props, ref) {
  return (
    <ThemeProvider scheme="dark">
      <View ref={ref} collapsable={false} style={{ alignSelf: 'center' }}>
        <CardBody {...props} />
      </View>
    </ThemeProvider>
  );
});
