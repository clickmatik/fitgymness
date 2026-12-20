import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import { AppText, Button, Card, EmptyState, SkeletonCard, StackScreen } from '@/components/ui';
import { achievementText } from '@/content/achievements';
import { useAuthStore } from '@/features/auth/state/authStore';
import { exerciseName, getExercise } from '@/features/exercises/domain/catalog';
import { availableActions, reportAgeHours, REVIEW_DEADLINE_HOURS, type ModerationAction, type OpenReport } from '@/features/moderation/domain/moderation';
import { useModerationStore } from '@/features/moderation/state/moderationStore';
import type { AchievementId } from '@/features/victory/domain/achievements';
import { confirmAsync, notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * Admin-only list of open reports (founder decision 2026-12-20). The server refuses every call
 * from non-admins; this screen only shows an empty state to them.
 */
export default function AdminReportsScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const userId = useAuthStore((s) => s.session?.user.id ?? null);
  const { isAdmin, reports, status, load } = useModerationStore();
  useFocusEffect(
    useCallback(() => {
      void load(userId);
    }, [userId, load]),
  );

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.md }}>
      {status === 'error' ? (
        <EmptyState icon="cloud-offline-outline" body={t('moderation.loadFailed')} />
      ) : status !== 'ready' ? (
        <SkeletonCard lines={4} />
      ) : !isAdmin ? (
        <EmptyState icon="lock-closed-outline" body={t('moderation.empty')} />
      ) : (
        <>
          <AppText variant="body" tone="secondary">
            {t('moderation.intro')}
          </AppText>
          {reports.length === 0 ? <EmptyState icon="checkmark-circle-outline" body={t('moderation.empty')} /> : reports.map((r) => <ReportCard key={r.reportId} report={r} />)}
        </>
      )}
    </StackScreen>
  );
}

function ReportCard({ report: r }: { report: OpenReport }) {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const act = useModerationStore((s) => s.act);
  const [busy, setBusy] = useState<ModerationAction | null>(null);
  const age = reportAgeHours(r.createdAt, new Date());
  const name = r.reportedDisplayName ? `${r.reportedDisplayName} (@${r.reportedHandle})` : r.reportedHandle ? `@${r.reportedHandle}` : '—';

  const onAct = async (action: ModerationAction) => {
    const ok = await confirmAsync({ title: t(`moderation.action.${action}`), message: t(`moderation.confirm.${action}`), confirmLabel: t(`moderation.action.${action}`), cancelLabel: t('common.cancel'), destructive: action !== 'dismiss' });
    if (!ok) return;
    setBusy(action);
    const done = await act(r.reportId, action);
    setBusy(null);
    if (!done) notify(t('moderation.title'), t('moderation.failed'));
  };

  return (
    <Card style={{ gap: spacing.xs }}>
      <AppText variant="bodyStrong">{t('moderation.target', { name })}</AppText>
      <AppText variant="body">{r.eventId ? t('moderation.post', { text: postText(r, t, i18n.language) }) : t('moderation.noPost')}</AppText>
      <AppText variant="caption" tone="secondary">
        {t('moderation.reasonLabel', { reason: t(`social.reason.${r.reason}`, { defaultValue: r.reason }) })} · {t('moderation.reportedBy', { handle: r.reporterHandle || '—' })} · {t('moderation.age', { count: age })}
      </AppText>
      {r.note ? (
        <AppText variant="caption" tone="secondary">
          {t('moderation.noteLabel', { note: r.note })}
        </AppText>
      ) : null}
      <AppText variant="caption" tone="secondary">
        {r.eventId ? `${t('moderation.reporters', { count: r.eventReporters })} · ` : ''}
        {t('moderation.userReporters', { count: r.userReporters })}
      </AppText>
      {r.eventHidden ? (
        <AppText variant="caption" tone="warning">
          {t('moderation.autoHidden')}
        </AppText>
      ) : null}
      {age >= REVIEW_DEADLINE_HOURS ? (
        <AppText variant="caption" tone="danger">
          {t('moderation.overdue')}
        </AppText>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs }}>
        {availableActions(r).map((a) => (
          <Button
            key={a}
            size="sm"
            variant={a === 'dismiss' ? 'secondary' : 'danger'}
            label={t(`moderation.action.${a}`)}
            loading={busy === a}
            disabled={busy != null}
            onPress={() => void onAct(a)}
          />
        ))}
      </View>
    </Card>
  );
}

function postText(r: OpenReport, t: TFunction, language: string): string {
  const p = r.eventPayload as Record<string, unknown> | null;
  if (!p) return r.eventKind ?? '—';
  if (r.eventKind === 'workout') return String(p.name ?? '');
  if (r.eventKind === 'achievement') {
    const copy = achievementText(String(p.achievementId) as AchievementId, language) as { title: string } | undefined;
    return copy?.title ?? String(p.achievementId);
  }
  if (r.eventKind === 'record') {
    const ex = getExercise(String(p.exerciseId));
    return ex ? exerciseName(ex, language) : String(p.exerciseId);
  }
  if (r.eventKind === 'streak') return t('social.feed.streak', { count: Number(p.days) || 0 });
  return '—';
}
