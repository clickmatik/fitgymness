import { router } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, SectionHeader, SkeletonCard, StackScreen, StatusBadge } from '@/components/ui';
import { POWER_XP } from '@/config/powerLevel';
import { AchievementList, PowerLevelBlock, StreakBlock } from '@/features/victory/components/VictoryParts';
import { nextAchievements, recentAchievements, type AchievementCategory } from '@/features/victory/domain/achievements';
import { usePauseStore } from '@/features/victory/state/pauseStore';
import { useVictory } from '@/features/victory/state/useVictory';
import { useTheme } from '@/theme/ThemeProvider';

const CATEGORIES: AchievementCategory[] = ['training', 'strength', 'wellbeing'];

/**
 * Power Level and achievements (Victory), derived from what the user logged on this device.
 * Values and names are provisional until the founder approves them.
 */
export default function VictoryScreen() {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const { victory, streak, loaded, error } = useVictory();
  const pause = usePauseStore((s) => s.pause);
  const resume = usePauseStore((s) => s.resume);
  const dateFormat = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short', year: 'numeric' });

  if (error) {
    return (
      <StackScreen>
        <AppText tone="danger">{t('victory.loadError')}</AppText>
      </StackScreen>
    );
  }
  if (!loaded || !victory) {
    return (
      <StackScreen contentContainerStyle={{ gap: spacing.md }}>
        <SkeletonCard lines={3} />
        <SkeletonCard lines={4} />
      </StackScreen>
    );
  }

  const share = (id: string) => router.push({ pathname: '/share-card', params: { kind: 'achievement', id } });
  const unlocked = victory.achievements.filter((a) => a.unlockedOn).length;
  const recent = recentAchievements(victory.achievements, 3);
  const next = nextAchievements(victory.achievements, 3);

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.md }}>
      <Card variant="accent" style={{ gap: spacing.md }}>
        <PowerLevelBlock level={victory.level} />
      </Card>
      {streak ? (
        <Card style={{ gap: spacing.md }}>
          <StreakBlock streak={streak} />
          {streak.paused ? (
            <Button label={t('streak.resume')} icon="play-outline" onPress={resume} />
          ) : (
            <Button label={t('streak.pause')} icon="pause-outline" variant="secondary" onPress={pause} />
          )}
          <AppText variant="caption" tone="tertiary">
            {t('streak.pauseNote')}
          </AppText>
          <AppText variant="caption" tone="tertiary">
            {t('streak.how', { goal: streak.goal, rest: streak.allowedRest })}
          </AppText>
        </Card>
      ) : null}
      <Card style={{ gap: spacing.sm }}>
        <StatusBadge kind="sample" label={t('victory.provisional')} />
        <AppText variant="bodyStrong">{t('victory.howTitle')}</AppText>
        <AppText variant="caption" tone="secondary">
          {t('victory.howWorkout', { xp: POWER_XP.workout })}
        </AppText>
        <AppText variant="caption" tone="secondary">
          {t('victory.howRecord', { xp: POWER_XP.record, max: POWER_XP.maxRecordsPerWorkout })}
        </AppText>
        <AppText variant="caption" tone="secondary">
          {t('victory.howAchievement', { xp: POWER_XP.achievement })}
        </AppText>
        <AppText variant="caption" tone="secondary">
          {t('victory.howSafe')}
        </AppText>
      </Card>

      {recent.length > 0 ? (
        <View>
          <SectionHeader title={t('victory.recent')} />
          <AchievementList items={recent} dateFormat={dateFormat} onShare={share} />
        </View>
      ) : null}
      {next.length > 0 ? (
        <View>
          <SectionHeader title={t('victory.next')} />
          <AchievementList items={next} dateFormat={dateFormat} onShare={share} />
        </View>
      ) : null}

      <AppText variant="caption" tone="secondary">
        {t('victory.count', { unlocked, total: victory.achievements.length })}
      </AppText>
      {CATEGORIES.map((c) => (
        <View key={c}>
          <SectionHeader title={t(`victory.category.${c}`)} />
          <AchievementList items={victory.achievements.filter((a) => a.category === c)} dateFormat={dateFormat} onShare={share} />
        </View>
      ))}
      <AppText variant="caption" tone="tertiary">
        {t('victory.localNote')}
      </AppText>
    </StackScreen>
  );
}
