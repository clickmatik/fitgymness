import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Icon } from '@/components/ui';
import { formatDuration } from '@/lib/time';
import { useTheme } from '@/theme/ThemeProvider';

import { completedSetCount } from '../domain/calculations';
import { activeRestFor, restRemainingSeconds } from '../domain/restTimer';
import { useRestTimerStore } from '../state/restTimerStore';
import { useWorkoutStore } from '../state/workoutStore';
import { useElapsed } from './ActiveWorkoutBanner';

/**
 * Large card docked above the tab bar while a workout is in progress, on every tab
 * (also after leaving and reopening the app): elapsed time, sets, the running rest
 * with +15 s / remove, and a "¿Seguir entreno?" button that returns to the workout.
 */
export function ActiveWorkoutDock() {
  const { t } = useTranslation();
  const { colors, spacing, radii, shadows } = useTheme();
  const active = useWorkoutStore((s) => s.active);
  const elapsed = useElapsed(active?.startedAt ?? null);
  const restEndsAt = useRestTimerStore((s) => s.endsAt);
  const restSessionId = useRestTimerStore((s) => s.sessionId);
  const extendRest = useRestTimerStore((s) => s.extend);
  const stopRest = useRestTimerStore((s) => s.stop);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [active]);

  if (!active) return null;
  const rest = activeRestFor({ endsAt: restEndsAt, sessionId: restSessionId }, active.id, now);
  const restLeft = restRemainingSeconds(rest, now);
  const summary = `${formatDuration(elapsed)} · ${t('common.sets', { count: completedSetCount(active) })}`;

  return (
    <View
      style={{
        marginHorizontal: spacing.md,
        marginBottom: spacing.sm,
        padding: spacing.md,
        gap: spacing.md,
        borderRadius: radii.lg,
        backgroundColor: colors.surfaceElevated,
        borderWidth: 1,
        borderColor: colors.accentGlow,
        boxShadow: shadows.raised,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }} accessible accessibilityLabel={`${t('home.workoutInProgress')}: ${active.name}. ${summary}`}>
        <View style={{ width: 44, height: 44, borderRadius: radii.pill, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="barbell" color={colors.textOnAccent} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="overline" tone="accent" uppercase>
            {t('home.workoutInProgress')}
          </AppText>
          <AppText variant="heading" numberOfLines={1}>
            {active.name}
          </AppText>
          <AppText variant="caption" tone="secondary" tabular>
            {summary}
          </AppText>
        </View>
      </View>
      {restLeft > 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }} accessibilityLiveRegion="polite">
          <View style={{ flex: 1 }}>
            <AppText variant="overline" tone="secondary" uppercase>
              {t('workout.rest')}
            </AppText>
            <AppText variant="metric" tone="accent" tabular>
              {formatDuration(restLeft)}
            </AppText>
          </View>
          <Button label={t('workout.restAdd')} variant="outline" size="sm" onPress={() => void extendRest()} />
          <Button label={t('workout.dockRestRemove')} variant="ghost" size="sm" onPress={() => void stopRest()} />
        </View>
      ) : null}
      <Button label={t('workout.dockContinue')} icon="play" size="lg" accessibilityLabel={`${t('workout.dockContinue')}: ${active.name}`} onPress={() => router.push('/workout/active')} />
    </View>
  );
}
