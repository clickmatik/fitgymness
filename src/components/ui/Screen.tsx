import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSettingsStore } from '@/features/settings/settingsStore';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

import { AppText } from './AppText';
import { IconButton } from './IconButton';

export interface TabScreenProps extends ScrollViewProps {
  title: string;
  eyebrow?: string;
  children: ReactNode;
}

/**
 * Standard tab screen: large title, profile/settings entry point top-right
 * (FITGYMNESS_MASTER §3.1), safe areas and consistent gutters.
 */
export function TabScreen({ title, eyebrow, children, contentContainerStyle, ...rest }: TabScreenProps) {
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={[{ paddingTop: insets.top + spacing.lg, paddingHorizontal: spacing.xl, paddingBottom: spacing.huge * 2 }, contentContainerStyle]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      {...rest}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.md, marginBottom: spacing.xl }}>
        <View style={{ flex: 1, gap: spacing.xs }}>
          {eyebrow ? (
            <AppText variant="overline" tone="accent" uppercase numberOfLines={1}>
              {eyebrow}
            </AppText>
          ) : null}
          <AppText variant="display" accessibilityRole="header" numberOfLines={2}>
            {title}
          </AppText>
        </View>
        <ProfileButton />
      </View>
      {children}
    </ScrollView>
  );
}

export function ProfileButton() {
  const { t } = useTranslation();
  const { colors, radii } = useTheme();
  const name = useSettingsStore((s) => s.displayName);
  const initial = name.trim().charAt(0).toUpperCase();
  if (!initial) {
    return <IconButton icon="person-outline" filled size={22} accessibilityLabel={t('header.openProfile')} onPress={() => router.push('/profile')} />;
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('header.openProfile')}
      onPress={() => router.push('/profile')}
      hitSlop={6}
      style={({ pressed }) => ({
        width: touchTarget,
        height: touchTarget,
        borderRadius: radii.pill,
        backgroundColor: colors.surfaceElevated,
        borderWidth: 1.5,
        borderColor: colors.accent,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <AppText variant="metricSmall" tone="primary">
        {initial}
      </AppText>
    </Pressable>
  );
}

/** Plain stack screen body (used inside modal/stack routes that have a native header). */
export function StackScreen({ children, contentContainerStyle, ...rest }: ScrollViewProps & { children: ReactNode }) {
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={[{ paddingHorizontal: spacing.xl, paddingTop: spacing.lg, paddingBottom: insets.bottom + spacing.huge }, contentContainerStyle]}
      keyboardShouldPersistTaps="handled"
      {...rest}
    >
      {children}
    </ScrollView>
  );
}
