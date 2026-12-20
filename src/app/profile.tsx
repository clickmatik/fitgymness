import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, FeatureRow, ListGroup, Stat, StackScreen, StatusBadge, TextField } from '@/components/ui';
import { PRICING } from '@/config/pricing';
import { AccountSection } from '@/features/auth/components/AccountSection';
import { useAuthStore } from '@/features/auth/state/authStore';
import { useModerationStore } from '@/features/moderation/state/moderationStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { usePlan } from '@/features/subscription/state/subscriptionStore';
import { useTrainingStats } from '@/features/workouts/state/useTrainingStats';
import { formatWeight } from '@/lib/units';
import { useTheme } from '@/theme/ThemeProvider';

/** Identity header: avatar initial, name and current plan. */
function ProfileHeader() {
  const { t } = useTranslation();
  const { colors, spacing, radii, shadows } = useTheme();
  const displayName = useSettingsStore((s) => s.displayName);
  const plan = usePlan();
  const initial = displayName.trim().charAt(0).toUpperCase();
  return (
    <View style={{ alignItems: 'center', gap: spacing.md, paddingVertical: spacing.lg }}>
      <View
        style={{
          width: 88,
          height: 88,
          borderRadius: radii.pill,
          borderWidth: 2,
          borderColor: colors.accent,
          backgroundColor: colors.surfaceElevated,
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: shadows.glow,
        }}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <AppText variant="display" style={{ fontSize: 40, lineHeight: 44 }}>
          {initial || '·'}
        </AppText>
      </View>
      <View style={{ alignItems: 'center', gap: spacing.xs }}>
        <AppText variant="title" accessibilityRole="header">
          {displayName.trim() || t('profile.title')}
        </AppText>
        <StatusBadge kind={plan === 'pro' ? 'pro' : 'planned'} label={plan === 'pro' ? t('subscription.pro') : t('subscription.free')} />
      </View>
    </View>
  );
}

/** All-time numbers from completed workouts on this device (real data only). */
function ProfileStats() {
  const { t, i18n } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  const unit = useSettingsStore((s) => s.weightUnit);
  const { stats } = useTrainingStats('all');
  if (!stats) return null;
  const hours = Math.round(stats.totalSeconds / 360) / 10;
  return (
    <View style={{ flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, gap: spacing.md }}>
      <Stat size="sm" label={t('progress.workoutsLogged')} value={String(stats.workouts)} />
      <Stat size="sm" label={t('progress.totalVolume')} value={formatWeight(stats.volumeKg, unit, i18n.language)} unit={unit} />
      <Stat size="sm" label={t('stats.totalTime')} value={new Intl.NumberFormat(i18n.language).format(hours)} unit="h" />
    </View>
  );
}

export default function ProfileScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const displayName = useSettingsStore((s) => s.displayName);
  const setDisplayName = useSettingsStore((s) => s.setDisplayName);
  return (
    <StackScreen>
      <ProfileHeader />
      <ProfileStats />

      <View style={{ marginTop: spacing.xl }}>
        <TextField
          label={t('profile.displayName')}
          value={displayName}
          onChangeText={setDisplayName}
          placeholder={t('profile.displayNamePlaceholder')}
          maxLength={40}
          autoComplete="name"
        />
      </View>

      <ListGroup style={{ marginTop: spacing.xl }}>
        <FeatureRow icon="settings-outline" title={t('profile.settings')} onPress={() => router.push('/settings')} />
        <FeatureRow icon="barbell-outline" title={t('settings.editPreferences')} onPress={() => router.push({ pathname: '/onboarding', params: { mode: 'edit' } })} />
        <FeatureRow
          icon="diamond-outline"
          title={t('profile.subscription')}
          description={`${t('profile.subscriptionPlanned')} ${t('profile.pricePreview', { monthly: PRICING.proMonthly, annual: PRICING.proAnnual })}`}
          onPress={() => router.push('/subscription')}
        />
        <FeatureRow icon="people-outline" title={t('profile.friends')} description={t('profile.friendsDesc')} onPress={() => router.push('/social')} />
        <ModerationRow />
      </ListGroup>

      <View style={{ marginTop: spacing.xl }}>
        <AccountSection />
      </View>
    </StackScreen>
  );
}

/** Admins only: open reports to review (the server decides who is an admin). */
function ModerationRow() {
  const { t } = useTranslation();
  const userId = useAuthStore((s) => s.session?.user.id ?? null);
  const { isAdmin, reports, load } = useModerationStore();
  useFocusEffect(
    useCallback(() => {
      void load(userId);
    }, [userId, load]),
  );
  if (!isAdmin) return null;
  return (
    <FeatureRow
      icon="shield-checkmark-outline"
      title={t('moderation.rowTitle')}
      description={reports.length > 0 ? t('moderation.rowDesc', { count: reports.length }) : t('moderation.rowNone')}
      badge={reports.length > 0 ? { kind: 'live', label: String(reports.length) } : undefined}
      onPress={() => router.push('/admin-reports')}
    />
  );
}
