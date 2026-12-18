import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Linking, Pressable, Switch, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Card, FeatureRow, SectionHeader, SegmentedControl, StackScreen } from '@/components/ui';
import { AccountSection } from '@/features/auth/components/AccountSection';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { useRestTimerStore } from '@/features/workouts/state/restTimerStore';
import { formatDuration } from '@/lib/time';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

const REST_OPTIONS = [60, 90, 120, 180];

export default function SettingsScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const s = useSettingsStore();

  return (
    <StackScreen>
      <SectionHeader title={t('settings.account')} />
      <AccountSection showDanger />

      <SectionHeader title={t('settings.appearance')} />
      <Card style={{ gap: spacing.lg }}>
        <Labeled label={t('settings.theme')}>
          <SegmentedControl
            accessibilityLabel={t('settings.theme')}
            value={s.themePreference}
            onChange={s.setThemePreference}
            segments={[
              { value: 'system', label: t('settings.themeSystem') },
              { value: 'dark', label: t('settings.themeDark') },
              { value: 'light', label: t('settings.themeLight') },
            ]}
          />
        </Labeled>
        <Labeled label={t('settings.language')}>
          <SegmentedControl
            accessibilityLabel={t('settings.language')}
            value={s.language}
            onChange={s.setLanguage}
            segments={[
              { value: 'system', label: t('settings.languageSystem') },
              { value: 'es', label: 'Español' },
              { value: 'en', label: 'English' },
            ]}
          />
        </Labeled>
      </Card>

      <SectionHeader title={t('settings.training')} />
      <Card style={{ gap: spacing.lg }}>
        <Labeled label={t('settings.units')}>
          <SegmentedControl
            accessibilityLabel={t('settings.units')}
            value={s.weightUnit}
            onChange={s.setWeightUnit}
            segments={[
              { value: 'kg', label: t('common.kg') },
              { value: 'lb', label: t('common.lb') },
            ]}
          />
        </Labeled>
        <Labeled label={t('settings.lengthUnit')}>
          <SegmentedControl
            accessibilityLabel={t('settings.lengthUnit')}
            value={s.lengthUnit}
            onChange={s.setLengthUnit}
            segments={[
              { value: 'cm', label: t('common.cm') },
              { value: 'in', label: t('common.in') },
            ]}
          />
        </Labeled>
        <Labeled label={t('settings.restTimer')}>
          <SegmentedControl
            accessibilityLabel={t('settings.restTimer')}
            value={String(s.defaultRestSeconds)}
            onChange={(v) => s.setDefaultRestSeconds(Number(v))}
            segments={REST_OPTIONS.map((sec) => ({ value: String(sec), label: formatDuration(sec) }))}
          />
        </Labeled>
        <Labeled label={t('settings.effortScale')}>
          <SegmentedControl
            accessibilityLabel={t('settings.effortScale')}
            value={s.effortScale}
            onChange={s.setEffortScale}
            segments={[
              { value: 'rir', label: t('workout.effort.rir') },
              { value: 'rpe', label: t('workout.effort.rpe') },
              { value: 'off', label: t('settings.effortOff') },
            ]}
          />
          <AppText variant="caption" tone="secondary">
            {t('settings.effortHelp')}
          </AppText>
        </Labeled>
        <RestAlertToggle />
        <ToggleRow label={t('settings.haptics')} value={s.hapticsEnabled} onChange={s.setHapticsEnabled} />
        <FeatureRow icon="barbell-outline" title={t('settings.editPreferences')} onPress={() => router.push({ pathname: '/onboarding', params: { mode: 'edit' } })} />
      </Card>

      <SectionHeader title={t('settings.wellbeing')} />
      <Card>
        <ToggleRow label={t('settings.wellbeing')} description={t('settings.wellbeingDesc')} value={s.wellbeingMode} onChange={s.setWellbeingMode} />
        <FeatureRow icon="notifications-outline" title={t('reminders.title')} description={t('reminders.settingsDesc')} onPress={() => router.push('/reminders')} />
      </Card>

      <SectionHeader title={t('settings.privacy')} />
      <Card>
        <AppText variant="body" tone="secondary">
          {t('settings.privacyBody')}
        </AppText>
        <FeatureRow
          icon="download-outline"
          title={t('privacy.export.settingsRow')}
          description={t('privacy.export.settingsRowDesc')}
          onPress={() => router.push('/data-export')}
        />
        <FeatureRow icon="shield-checkmark-outline" title={t('legal.privacy')} description={t('legal.settingsDesc')} onPress={() => router.push({ pathname: '/legal', params: { doc: 'privacy' } })} />
        <FeatureRow icon="document-text-outline" title={t('legal.terms')} description={t('legal.settingsDesc')} onPress={() => router.push({ pathname: '/legal', params: { doc: 'terms' } })} />
      </Card>

      <AppText variant="caption" tone="secondary" align="center" style={{ marginTop: spacing.xxl, color: colors.textSecondary }}>
        {t('settings.version', { version: Constants.expoConfig?.version ?? '—' })}
      </AppText>
    </StackScreen>
  );
}

function RestAlertToggle() {
  const { t } = useTranslation();
  const enabled = useSettingsStore((s) => s.restAlertsEnabled);
  const setEnabled = useSettingsStore((s) => s.setRestAlertsEnabled);
  const permission = useRestTimerStore((s) => s.permission);
  const applySetting = useRestTimerStore((s) => s.applySetting);
  const refreshPermission = useRestTimerStore((s) => s.refreshPermission);

  // Re-check when coming back from the system settings app.
  useEffect(() => {
    void refreshPermission();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshPermission();
    });
    return () => sub.remove();
  }, [refreshPermission]);

  const onChange = (value: boolean) => {
    setEnabled(value);
    void applySetting(value);
  };
  const note =
    permission === 'unsupported'
      ? t('settings.restAlertsUnsupported')
      : enabled && permission === 'denied'
        ? t('settings.restAlertsDenied')
        : t('settings.restAlertsHelp');
  return (
    <View>
      <ToggleRow label={t('settings.restAlerts')} description={note} value={enabled && permission !== 'unsupported'} onChange={onChange} />
      {enabled && permission === 'denied' ? (
        <FeatureRow icon="settings-outline" title={t('settings.openSystemSettings')} onPress={() => void Linking.openSettings()} />
      ) : null}
    </View>
  );
}

function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <AppText variant="bodyStrong">{label}</AppText>
      {children}
    </View>
  );
}

function ToggleRow({ label, description, value, onChange }: { label: string; description?: string; value: boolean; onChange: (v: boolean) => void }) {
  const { colors, spacing } = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      onPress={() => onChange(!value)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget }}
    >
      <View style={{ flex: 1 }}>
        <AppText variant="bodyStrong">{label}</AppText>
        {description ? (
          <AppText variant="caption" tone="secondary">
            {description}
          </AppText>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.accent, false: colors.surfaceHighlight }}
        thumbColor={colors.textPrimary}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      />
    </Pressable>
  );
}
