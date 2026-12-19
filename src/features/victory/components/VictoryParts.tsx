import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Card, IconBadge, ProgressBar, type IconName } from '@/components/ui';
import { achievementText, rankName } from '@/content/achievements';
import { useTheme } from '@/theme/ThemeProvider';

import type { AchievementCategory, AchievementState } from '../domain/achievements';
import type { LevelInfo } from '../domain/powerLevel';
import type { WeeklyStreak } from '../domain/streak';

export const CATEGORY_ICON: Record<AchievementCategory, IconName> = {
  training: 'barbell-outline',
  strength: 'trophy-outline',
  wellbeing: 'leaf-outline',
};

/** Level, rank and the bar towards the next level. */
export function PowerLevelBlock({ level }: { level: LevelInfo }) {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const nf = new Intl.NumberFormat(i18n.language);
  const fraction = level.xpForNextLevel ? level.xpIntoLevel / level.xpForNextLevel : 1;
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md }}>
        <IconBadge icon="flash" tone="solid" size={48} />
        <View style={{ flex: 1 }}>
          <AppText variant="caption" tone="secondary">
            {rankName(level.level, i18n.language)}
          </AppText>
          <AppText variant="title">{t('victory.level', { level: level.level })}</AppText>
        </View>
        <AppText variant="caption" tone="secondary">
          {t('victory.totalXp', { xp: nf.format(level.totalXp) })}
        </AppText>
      </View>
      <ProgressBar
        fraction={fraction}
        accessibilityLabel={
          level.xpForNextLevel
            ? t('victory.toNextA11y', { into: nf.format(level.xpIntoLevel), need: nf.format(level.xpForNextLevel), next: level.level + 1 })
            : t('victory.maxLevel')
        }
      />
      <AppText variant="caption" tone="secondary">
        {level.xpForNextLevel
          ? t('victory.toNext', { left: nf.format(level.xpForNextLevel - level.xpIntoLevel), next: level.level + 1 })
          : t('victory.maxLevel')}
      </AppText>
    </View>
  );
}

/** One achievement: unlocked ones show the day, locked ones their progress. */
export function AchievementRow({ state, dateFormat }: { state: AchievementState; dateFormat: Intl.DateTimeFormat }) {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const copy = achievementText(state.id, i18n.language);
  const unlocked = state.unlockedOn != null;
  const nf = new Intl.NumberFormat(i18n.language);
  const [y, m, d] = (state.unlockedOn ?? '2000-01-01').split('-').map(Number);
  const status = unlocked
    ? t('victory.unlockedOn', { date: dateFormat.format(new Date(y as number, (m as number) - 1, d as number)) })
    : t('victory.progress', { done: nf.format(state.progress), target: nf.format(state.target) });
  return (
    <View
      accessible
      accessibilityLabel={`${copy.title}. ${copy.description} ${status}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, opacity: unlocked ? 1 : 0.8 }}
    >
      <IconBadge icon={unlocked ? CATEGORY_ICON[state.category] : 'lock-closed-outline'} tone={unlocked ? 'accent' : 'neutral'} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="bodyStrong">{copy.title}</AppText>
        <AppText variant="caption" tone="secondary">
          {copy.description}
        </AppText>
        {unlocked ? (
          <AppText variant="caption" tone="accent">
            {status}
          </AppText>
        ) : (
          <View style={{ gap: 4, marginTop: 2 }}>
            <ProgressBar fraction={state.progress / state.target} height={4} accessibilityLabel={status} />
            <AppText variant="caption" tone="tertiary">
              {status}
            </AppText>
          </View>
        )}
      </View>
    </View>
  );
}

/** Card wrapper for a list of achievements, with thin dividers. */
export function AchievementList({ items, dateFormat }: { items: readonly AchievementState[]; dateFormat: Intl.DateTimeFormat }) {
  const { colors, spacing } = useTheme();
  return (
    <Card style={{ paddingVertical: spacing.sm }}>
      {items.map((a, i) => (
        <View key={a.id} style={i > 0 ? { borderTopWidth: 1, borderTopColor: colors.border } : undefined}>
          <AchievementRow state={a} dateFormat={dateFormat} />
        </View>
      ))}
    </Card>
  );
}

/** Weekly streak: weeks in a row, days trained in them, this week and saved rest weeks. */
export function StreakBlock({ streak, compact = false }: { streak: WeeklyStreak; compact?: boolean }) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const title = streak.weeks > 0 ? t('streak.weeks', { count: streak.weeks }) : t('streak.none');
  const week = streak.thisWeekMet ? t('streak.weekDone', { goal: streak.goal }) : t('streak.thisWeek', { done: streak.thisWeekDays, goal: streak.goal });
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <IconBadge icon="flame" tone={streak.weeks > 0 ? 'solid' : 'neutral'} size={compact ? 32 : 48} />
        <View style={{ flex: 1 }}>
          <AppText variant={compact ? 'bodyStrong' : 'title'}>{title}</AppText>
          <AppText variant="caption" tone="secondary">
            {streak.weeks > 0 ? t('streak.days', { count: streak.days }) : t('streak.start', { goal: streak.goal })}
          </AppText>
        </View>
      </View>
      <ProgressBar fraction={Math.min(1, streak.thisWeekDays / streak.goal)} height={compact ? 4 : 8} accessibilityLabel={week} />
      <AppText variant="caption" tone="secondary">
        {week}
      </AppText>
      {compact ? null : (
        <>
          <AppText variant="caption" tone="secondary">
            {t('streak.rest', { count: streak.restWeeks })}
          </AppText>
          {streak.bestWeeks > streak.weeks ? (
            <AppText variant="caption" tone="tertiary">
              {t('streak.best', { count: streak.bestWeeks })}
            </AppText>
          ) : null}
        </>
      )}
    </View>
  );
}
