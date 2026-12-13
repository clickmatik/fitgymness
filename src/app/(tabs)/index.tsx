import { router } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, FeatureRow, Icon, SectionHeader, StatusBadge, TabScreen, type IconName } from '@/components/ui';
import { messageOfTheDay, SLOGAN } from '@/content/phrases';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { ActiveWorkoutBanner } from '@/features/workouts/components/ActiveWorkoutBanner';
import { WeekStrip } from '@/features/workouts/components/WeekStrip';
import { useStartWorkout } from '@/features/workouts/state/useStartWorkout';
import { useWorkoutStore } from '@/features/workouts/state/workoutStore';
import { useTheme } from '@/theme/ThemeProvider';

function greetingKey(hour: number) {
  if (hour < 13) return 'home.greetingMorning' as const;
  if (hour < 20) return 'home.greetingAfternoon' as const;
  return 'home.greetingEvening' as const;
}

export default function HomeScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  const name = useSettingsStore((s) => s.displayName);
  const wellbeingMode = useSettingsStore((s) => s.wellbeingMode);
  const active = useWorkoutStore((s) => s.active);
  const weekDates = useWorkoutStore((s) => s.weekDates);
  const startWorkout = useStartWorkout();

  const greeting = `${t(greetingKey(new Date().getHours()))}, ${name.trim() || t('home.greetingFallbackName')}`;

  return (
    <TabScreen title={greeting} eyebrow={SLOGAN}>
      <AppText variant="body" tone="secondary" style={{ marginBottom: spacing.xl }}>
        {messageOfTheDay(i18n.language)}
      </AppText>

      {/* Next action */}
      {active ? (
        <ActiveWorkoutBanner />
      ) : (
        <Card style={{ gap: spacing.md }}>
          <AppText variant="overline" tone="secondary" uppercase>
            {t('home.todayWorkout')}
          </AppText>
          <AppText variant="heading">{t('home.noActiveWorkout')}</AppText>
          <Button label={t('home.startWorkout')} icon="play" size="lg" onPress={() => void startWorkout()} />
        </Card>
      )}

      {/* Consistency */}
      <SectionHeader title={t('home.weeklyConsistency')} />
      <Card style={{ gap: spacing.md }}>
        <WeekStrip dates={weekDates} />
        <AppText variant="caption" tone="secondary">
          {t('home.sessionsThisWeek', { count: weekDates.length })}
        </AppText>
      </Card>

      {/* Quick log (Nutrition) */}
      <SectionHeader title={t('home.quickLog')} right={<StatusBadge kind="planned" label={t('common.phase', { phase: '1–2' })} />} />
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <QuickAction icon="camera-outline" label={t('home.photoMeal')} />
        <QuickAction icon="chatbox-ellipses-outline" label={t('home.aiText')} />
        <QuickAction icon="create-outline" label={t('home.manualFood')} />
      </View>

      <SectionHeader title={t('home.nutritionToday')} />
      <Card>
        <AppText variant="body" tone="secondary">
          {wellbeingMode ? t('nutrition.wellbeingOn') : t('home.nutritionNotReady')}
        </AppText>
      </Card>

      {/* Power Level teaser */}
      <SectionHeader title={t('home.powerLevel')} right={<StatusBadge kind="planned" label={t('common.phase', { phase: 4 })} />} />
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
        <View style={{ width: 52, height: 52, borderRadius: radii.pill, borderWidth: 3, borderColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="flash" color={colors.accentText} />
        </View>
        <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
          {t('home.powerLevelPlanned')}
        </AppText>
      </Card>

      <View style={{ marginTop: spacing.xl }}>
        <FeatureRow icon="water-outline" title={t('home.hydration')} badge={{ kind: 'planned', label: t('common.phase', { phase: 4 }) }} />
        <FeatureRow icon="options-outline" title={t('home.customizeSoon')} onPress={() => router.push('/settings')} />
      </View>
    </TabScreen>
  );
}

function QuickAction({ icon, label }: { icon: IconName; label: string }) {
  const { colors, spacing, radii } = useTheme();
  const { t } = useTranslation();
  return (
    <View
      accessible
      accessibilityLabel={`${label}. ${t('common.comingSoon')}`}
      style={{ flex: 1, backgroundColor: colors.surface, borderRadius: radii.lg, paddingVertical: spacing.lg, alignItems: 'center', gap: spacing.sm, opacity: 0.6 }}
    >
      <Icon name={icon} color={colors.textSecondary} size={24} />
      <AppText variant="caption" tone="secondary" align="center" numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
}
