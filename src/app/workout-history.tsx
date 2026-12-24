import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, IconButton, Skeleton, StackScreen, Stat } from '@/components/ui';
import { dateFromKey, localDateKey } from '@/features/nutrition/domain/dates';
import { SessionHistoryList } from '@/features/workouts/components/SessionHistoryList';
import { countByDay, monthGrid, monthOf, monthSummary, sameMonth, shiftMonth, type MonthKey } from '@/features/workouts/domain/calendar';
import { useMonthHistory } from '@/features/workouts/state/useMonthHistory';
import { formatDuration } from '@/lib/time';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

/** Full workout history, one month at a time, with a calendar of training days. */
export default function WorkoutHistoryScreen() {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const thisMonth = monthOf(new Date());
  const [month, setMonth] = useState<MonthKey>(thisMonth);
  const [day, setDay] = useState<string | null>(null);
  const { sessions, loading, error } = useMonthHistory(month);
  const counts = useMemo(() => countByDay(sessions), [sessions]);
  const summary = useMemo(() => monthSummary(sessions), [sessions]);
  const rawTitle = new Date(month.year, month.month, 1).toLocaleDateString(i18n.language, { month: 'long', year: 'numeric' });
  const title = rawTitle.charAt(0).toUpperCase() + rawTitle.slice(1);
  const shown = day ? sessions.filter((s) => localDateKey(new Date(s.startedAt)) === day) : sessions;
  const go = (delta: number) => {
    setMonth(shiftMonth(month, delta));
    setDay(null);
  };

  return (
    <StackScreen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <IconButton icon="chevron-back" accessibilityLabel={t('workoutHistory.prev')} onPress={() => go(-1)} />
        <AppText variant="title" accessibilityRole="header">
          {title}
        </AppText>
        <IconButton icon="chevron-forward" accessibilityLabel={t('workoutHistory.next')} disabled={sameMonth(month, thisMonth)} onPress={() => go(1)} />
      </View>

      <Card style={{ gap: spacing.sm }}>
        <MonthCalendar month={month} counts={counts} selected={day} onSelect={(d) => setDay(d === day ? null : d)} />
      </Card>

      {loading ? (
        <Skeleton height={120} />
      ) : error ? (
        <Card>
          <AppText variant="body">{t('errors.database')}</AppText>
        </Card>
      ) : (
        <>
          <Card style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg }} testID="history-summary">
            <Stat label={t('workoutHistory.workouts')} value={String(summary.workouts)} />
            <Stat label={t('workoutHistory.days')} value={String(summary.activeDays)} />
            <Stat label={t('workoutHistory.sets')} value={String(summary.sets)} />
            {summary.totalSeconds > 0 ? <Stat label={t('workoutHistory.time')} value={formatDuration(summary.totalSeconds)} /> : null}
          </Card>
          {day ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <AppText variant="bodyStrong">{dateFromKey(day).toLocaleDateString(i18n.language, { weekday: 'long', day: 'numeric', month: 'long' })}</AppText>
              <Button label={t('workoutHistory.allMonth')} variant="ghost" onPress={() => setDay(null)} />
            </View>
          ) : null}
          <Card>
            <SessionHistoryList sessions={shown} emptyText={t('workoutHistory.empty')} />
          </Card>
        </>
      )}
    </StackScreen>
  );
}

function MonthCalendar({ month, counts, selected, onSelect }: { month: MonthKey; counts: Map<string, number>; selected: string | null; onSelect: (day: string) => void }) {
  const { t, i18n } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  const rows = useMemo(() => monthGrid(month), [month]);
  const today = localDateKey(new Date());
  // Monday-first weekday initials in the user's language (2026-12-07 is a Monday).
  const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2026, 11, 7 + i).toLocaleDateString(i18n.language, { weekday: 'narrow' }));
  return (
    <View style={{ gap: spacing.xxs }}>
      <View style={{ flexDirection: 'row' }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {weekdays.map((w, i) => (
          <AppText key={i} variant="caption" tone="tertiary" style={{ flex: 1, textAlign: 'center' }}>
            {w}
          </AppText>
        ))}
      </View>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row' }}>
          {row.map((key, c) => {
            if (!key) return <View key={c} style={{ flex: 1, height: touchTarget }} />;
            const n = counts.get(key) ?? 0;
            const isSel = key === selected;
            const dayNum = String(Number(key.slice(8)));
            const label = dateFromKey(key).toLocaleDateString(i18n.language, { day: 'numeric', month: 'long' });
            const inner = (
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: radii.pill,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: n > 0 ? colors.progress : 'transparent',
                  borderWidth: isSel || key === today ? 2 : 0,
                  borderColor: isSel ? colors.textPrimary : colors.border,
                }}
              >
                <AppText variant="caption" style={{ color: n > 0 ? colors.textOnAccent : colors.textSecondary, fontWeight: n > 0 ? '700' : '400' }}>
                  {dayNum}
                </AppText>
              </View>
            );
            return n > 0 ? (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityState={{ selected: isSel }}
                accessibilityLabel={t('workoutHistory.dayA11y', { date: label, count: n })}
                onPress={() => onSelect(key)}
                style={{ flex: 1, height: touchTarget, alignItems: 'center', justifyContent: 'center' }}
              >
                {inner}
              </Pressable>
            ) : (
              <View key={key} style={{ flex: 1, height: touchTarget, alignItems: 'center', justifyContent: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                {inner}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}
