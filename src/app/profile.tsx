import { router } from 'expo-router';
import { TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, FeatureRow, StackScreen } from '@/components/ui';
import { PRICING } from '@/config/pricing';
import { AccountSection } from '@/features/auth/components/AccountSection';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { useTheme } from '@/theme/ThemeProvider';

export default function ProfileScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radii, typography } = useTheme();
  const displayName = useSettingsStore((s) => s.displayName);
  const setDisplayName = useSettingsStore((s) => s.setDisplayName);
  return (
    <StackScreen>
      <AccountSection />

      <View style={{ marginTop: spacing.xl, gap: spacing.sm }}>
        <AppText variant="overline" tone="secondary" uppercase>
          {t('profile.displayName')}
        </AppText>
        <TextInput
          accessibilityLabel={t('profile.displayName')}
          value={displayName}
          onChangeText={setDisplayName}
          placeholder={t('profile.displayNamePlaceholder')}
          placeholderTextColor={colors.textSecondary}
          maxLength={40}
          autoComplete="name"
          style={{ height: 50, borderRadius: radii.md, backgroundColor: colors.surface, color: colors.textPrimary, paddingHorizontal: spacing.lg, ...typography.body }}
        />
      </View>

      <View style={{ marginTop: spacing.xl }}>
        <FeatureRow icon="settings-outline" title={t('profile.settings')} onPress={() => router.push('/settings')} />
        <FeatureRow icon="barbell-outline" title={t('settings.editPreferences')} onPress={() => router.push({ pathname: '/onboarding', params: { mode: 'edit' } })} />
        <FeatureRow icon="people-outline" title={t('profile.friends')} description={t('profile.friendsPlanned')} badge={{ kind: 'planned', label: t('common.phase', { phase: 5 }) }} />
        <FeatureRow
          icon="star-outline"
          title={t('profile.subscription')}
          description={`${t('profile.subscriptionPlanned')} ${t('profile.pricePreview', { monthly: PRICING.proMonthly, annual: PRICING.proAnnual })}`}
          badge={{ kind: 'planned', label: t('common.phase', { phase: 5 }) }}
        />
      </View>
    </StackScreen>
  );
}
