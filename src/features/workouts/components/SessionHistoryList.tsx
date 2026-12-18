import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, EmptyState, Icon } from '@/components/ui';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { formatDuration, secondsBetween } from '@/lib/time';
import { formatWeight } from '@/lib/units';
import { useTheme } from '@/theme/ThemeProvider';

import type { SessionSummaryRow } from '../data/workoutRepository';

export function SessionHistoryList({ sessions, emptyText }: { sessions: SessionSummaryRow[]; emptyText: string }) {
  const { t, i18n } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  const unit = useSettingsStore((s) => s.weightUnit);
  if (sessions.length === 0) {
    return <EmptyState compact icon="time-outline" body={emptyText} />;
  }
  const dateFmt = new Intl.DateTimeFormat(i18n.language, { weekday: 'short' });
  const monthFmt = new Intl.DateTimeFormat(i18n.language, { month: 'short' });
  return (
    <View>
      {sessions.map((s, idx) => (
        <Pressable
          key={s.id}
          accessibilityRole="button"
          accessibilityLabel={t('pastWorkout.open', { name: s.name })}
          onPress={() => router.push({ pathname: '/workout/session', params: { id: s.id } })}
          style={({ pressed }) => ({
            opacity: pressed ? 0.6 : 1,
            paddingVertical: spacing.md,
            borderTopWidth: idx === 0 ? 0 : 1,
            borderTopColor: colors.border,
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
          })}
        >
          <View
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            style={{ width: 48, height: 52, borderRadius: radii.md, backgroundColor: colors.surfaceElevated, alignItems: 'center', justifyContent: 'center' }}
          >
            <AppText variant="metricSmall" tabular style={{ lineHeight: 22 }}>
              {new Date(s.startedAt).getDate()}
            </AppText>
            <AppText variant="overline" tone="secondary" uppercase style={{ fontSize: 9, lineHeight: 11 }}>
              {monthFmt.format(new Date(s.startedAt)).replace('.', '')}
            </AppText>
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="bodyStrong" numberOfLines={1}>
              {s.name}
            </AppText>
            <AppText variant="caption" tone="secondary" numberOfLines={1}>
              <AppText variant="caption" tone="secondary" style={{ textTransform: 'capitalize' }}>{dateFmt.format(new Date(s.startedAt))}</AppText> · {t('common.exercises', { count: s.exerciseCount })} · {t('common.sets', { count: s.setCount })}
            </AppText>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <AppText variant="bodyStrong" tabular>
              {formatWeight(s.volumeKg, unit, i18n.language)} {unit}
            </AppText>
            <AppText variant="caption" tone="secondary" tabular>
              {s.endedAt ? formatDuration(secondsBetween(s.startedAt, s.endedAt)) : ''}
            </AppText>
          </View>
          <Icon name="chevron-forward" size={18} color={colors.textTertiary} />
        </Pressable>
      ))}
    </View>
  );
}
