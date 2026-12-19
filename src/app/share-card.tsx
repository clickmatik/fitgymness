import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import type { ViewInstance } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, SkeletonCard, StackScreen } from '@/components/ui';
import { achievementText, rankName } from '@/content/achievements';
import { addDays, localDateKey } from '@/features/nutrition/domain/dates';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { ShareCard, type ShareCardProps } from '@/features/sharing/components/ShareCard';
import { shareViewAsImage } from '@/features/sharing/data/shareImage';
import { PublishToFriends } from '@/features/social/components/SocialParts';
import { achievementShare, recordShares, workoutShare, type ShareRequest } from '@/features/social/domain/social';
import { shareFileName, weekShareStats, workoutShareStats, type ShareStat } from '@/features/sharing/domain/shareCards';
import type { AchievementId } from '@/features/victory/domain/achievements';
import { useVictory } from '@/features/victory/state/useVictory';
import { useWeekSummary } from '@/features/wellbeing/state/useWeekSummary';
import { completedSetCount, isCountedSet, sessionVolumeKg } from '@/features/workouts/domain/calculations';
import type { WorkoutSession } from '@/features/workouts/domain/types';
import { getWorkoutRepository, useWorkoutStore } from '@/features/workouts/state/workoutStore';
import { notify } from '@/lib/dialogs';
import { formatDuration, secondsBetween } from '@/lib/time';
import { formatWeight } from '@/lib/units';
import { useTheme } from '@/theme/ThemeProvider';

type Kind = 'achievement' | 'week' | 'workout';

/**
 * Preview of a shareable image (achievement, week or finished workout) and the button that
 * opens the system share sheet. The image is made on the device; nothing is uploaded by the app.
 */
export default function ShareCardScreen() {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const params = useLocalSearchParams<{ kind?: string; id?: string; weekStart?: string }>();
  const kind: Kind = params.kind === 'week' || params.kind === 'workout' ? params.kind : 'achievement';
  const ref = useRef<ViewInstance>(null);
  const [busy, setBusy] = useState(false);
  const unit = useSettingsStore((s) => s.weightUnit);
  const nf = new Intl.NumberFormat(i18n.language);
  const dayFmt = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short' });
  const fullFmt = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'long', year: 'numeric' });
  const fromKey = (k: string) => new Date(`${k}T12:00:00`);

  const { victory, streak, gain, loaded } = useVictory(kind === 'workout' ? params.id : undefined);
  const weekStart = params.weekStart ?? localDateKey(new Date());
  const week = useWeekSummary(weekStart);
  const history = useWorkoutStore((s) => s.history);
  const [session, setSession] = useState<WorkoutSession | null>(null);
  useEffect(() => {
    if (kind !== 'workout' || !params.id) return;
    void getWorkoutRepository()
      .then((r) => r.getSession(params.id as string))
      .then(setSession);
  }, [kind, params.id, history]);

  const statValue = (s: ShareStat): string => {
    if (s.key === 'duration') return formatDuration(s.value);
    if (s.key === 'volume') return `${formatWeight(s.value, unit, i18n.language)} ${unit}`;
    if (s.key === 'xp') return `+${nf.format(s.value)}`;
    return nf.format(s.value);
  };
  const toCardStats = (list: ShareStat[]) => list.map((s) => ({ label: t(`share.stat.${s.key}`, { count: s.value }), value: statValue(s) }));
  const footnote = victory
    ? [t('victory.level', { level: victory.level.level }) + ` · ${rankName(victory.level.level, i18n.language)}`, streak && streak.days > 0 ? t('streak.days', { count: streak.days }) : null]
        .filter(Boolean)
        .join(' · ')
    : undefined;

  let card: ShareCardProps | null = null;
  let publish: ShareRequest | null = null;
  let publishExtra: ShareRequest[] = [];
  let dateKey = localDateKey(new Date());
  if (kind === 'achievement' && victory) {
    const a = victory.achievements.find((x) => x.id === params.id && x.unlockedOn);
    if (a) {
      const copy = achievementText(a.id as AchievementId, i18n.language);
      dateKey = a.unlockedOn as string;
      publish = achievementShare({ achievementId: a.id, unlockedOn: dateKey });
      card = { icon: 'trophy', eyebrow: t('share.achievementEyebrow'), title: copy.title, subtitle: `${copy.description} ${fullFmt.format(fromKey(dateKey))}`, stats: [], footnote };
    }
  } else if (kind === 'week' && week.summary) {
    dateKey = weekStart;
    card = {
      icon: 'calendar',
      eyebrow: t('share.weekEyebrow'),
      title: t('weekSummary.range', { from: dayFmt.format(fromKey(weekStart)), to: dayFmt.format(fromKey(addDays(weekStart, 6))) }),
      stats: toCardStats(weekShareStats(week.summary, streak)),
      footnote,
    };
  } else if (kind === 'workout' && session) {
    dateKey = localDateKey(new Date(session.startedAt));
    publish = workoutShare({
      sessionId: session.id,
      name: session.name,
      startedAt: session.startedAt,
      durationSeconds: session.endedAt ? secondsBetween(session.startedAt, session.endedAt) : null,
      exercises: session.exercises.length,
      sets: completedSetCount(session),
    });
    const recordIds = [...new Set((victory?.events ?? []).filter((e) => e.source === 'record' && e.sessionId === session.id && e.exerciseId).map((e) => e.exerciseId as string))];
    publishExtra = recordShares({
      sessionId: session.id,
      startedAt: session.startedAt,
      records: recordIds.map((exerciseId) => ({
        exerciseId,
        sets: session.exercises.filter((x) => x.exerciseId === exerciseId).flatMap((x) => x.sets.map((set) => ({ weightKg: set.weightKg, reps: set.reps, counted: isCountedSet(set) }))),
      })),
    });
    card = {
      icon: 'barbell',
      eyebrow: t('share.workoutEyebrow'),
      title: session.name,
      subtitle: fullFmt.format(new Date(session.startedAt)),
      stats: toCardStats(
        workoutShareStats({
          durationSeconds: session.endedAt ? secondsBetween(session.startedAt, session.endedAt) : null,
          sets: completedSetCount(session),
          volumeKg: sessionVolumeKg(session),
          records: victory?.events.filter((e) => e.source === 'record' && e.sessionId === session.id).length ?? 0,
          xp: gain?.xp ?? null,
        }),
      ),
      footnote,
    };
  }

  const onShare = async () => {
    setBusy(true);
    try {
      const result = await shareViewAsImage(ref, shareFileName(kind, dateKey), t('share.dialogTitle'));
      if (result === 'unavailable') notify(t('share.unavailableTitle'), t('share.unavailableBody'));
    } catch {
      notify(t('share.failedTitle'), t('share.failedBody'));
    } finally {
      setBusy(false);
    }
  };

  const ready = kind === 'week' ? week.loaded && loaded : kind === 'workout' ? loaded && session != null : loaded;
  return (
    <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
      {!ready ? (
        <SkeletonCard lines={6} />
      ) : card ? (
        <>
          <ShareCard ref={ref} {...card} />
          <Button label={t('share.button')} icon="share-outline" size="lg" loading={busy} onPress={() => void onShare()} />
          <AppText variant="caption" tone="secondary" align="center">
            {t('share.privacyNote')}
          </AppText>
          {publish ? <PublishToFriends request={publish} extra={publishExtra} /> : null}
        </>
      ) : (
        <AppText tone="secondary">{t('share.nothing')}</AppText>
      )}
    </StackScreen>
  );
}
