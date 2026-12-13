import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Icon, PressableCard } from '@/components/ui';
import { formatDuration, secondsBetween } from '@/lib/time';
import { useTheme } from '@/theme/ThemeProvider';

import { completedSetCount } from '../domain/calculations';
import { useWorkoutStore } from '../state/workoutStore';

/** Shows a resumable in-progress workout (also after an app kill). */
export function ActiveWorkoutBanner() {
  const { t } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  const active = useWorkoutStore((s) => s.active);
  const elapsed = useElapsed(active?.startedAt ?? null);
  if (!active) return null;
  return (
    <PressableCard
      accessibilityLabel={`${t('home.resumeWorkout')}: ${active.name}`}
      onPress={() => router.push('/workout/active')}
      style={{ backgroundColor: colors.accent, borderRadius: radii.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md }}
    >
      <View style={{ width: 44, height: 44, borderRadius: radii.pill, backgroundColor: 'rgba(16,20,16,0.12)', alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="play" color={colors.textOnAccent} />
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="overline" tone="onAccent" uppercase>
          {t('home.workoutInProgress')}
        </AppText>
        <AppText variant="heading" tone="onAccent" numberOfLines={1}>
          {active.name}
        </AppText>
        <AppText variant="caption" tone="onAccent" tabular>
          {formatDuration(elapsed)} · {t('common.sets', { count: completedSetCount(active) })}
        </AppText>
      </View>
      <Icon name="chevron-forward" color={colors.textOnAccent} />
    </PressableCard>
  );
}

export function useElapsed(startIso: string | null): number {
  const [now, setNow] = useState(() => new Date().toISOString());
  useEffect(() => {
    if (!startIso) return;
    const id = setInterval(() => setNow(new Date().toISOString()), 1000);
    return () => clearInterval(id);
  }, [startIso]);
  return startIso ? secondsBetween(startIso, now) : 0;
}
