import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card } from '@/components/ui';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';

import { QUICK_AMOUNTS_ML, waterProgress } from '../domain/hydration';
import { useHydrationStore } from '../state/hydrationStore';
import { useWaterDay } from '../state/useWater';
import { formatLitres } from './format';

export function WaterBar({ fraction, label }: { fraction: number; label: string }) {
  const { colors, radii } = useTheme();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(fraction * 100)}
      style={{ height: 8, borderRadius: radii.pill, backgroundColor: colors.surfaceElevated, overflow: 'hidden' }}
    >
      <View style={{ width: `${fraction * 100}%`, height: '100%', backgroundColor: colors.accent }} />
    </View>
  );
}

const QUICK_KEYS = ['glass', 'can', 'bottle'] as const;

/**
 * Water for one day: total, progress to the user's goal (if any) and quick-add buttons.
 * `showDetails` adds a link to the full hydration screen.
 */
export function WaterCard({ date, showDetails = true }: { date: string; showDetails?: boolean }) {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const goal = useProfileStore((s) => s.preferences.waterGoalMl);
  const add = useHydrationStore((s) => s.add);
  const remove = useHydrationStore((s) => s.remove);
  const day = useWaterDay(date);
  const [lastAdded, setLastAdded] = useState<{ id: string; date: string; ml: number } | null>(null);
  const progress = waterProgress(day.totalMl, goal);
  const lang = i18n.language;
  const total = formatLitres(day.totalMl, lang);

  const onAdd = async (ml: number) => {
    const id = await add(date, ml);
    if (id) setLastAdded({ id, date, ml });
    else notify(t('hydration.saveFailedTitle'), t('errors.database'));
  };
  const onUndo = async () => {
    if (!lastAdded) return;
    const ok = await remove(lastAdded.id);
    if (ok) setLastAdded(null);
    else notify(t('hydration.saveFailedTitle'), t('errors.database'));
  };
  const undo = lastAdded && lastAdded.date === date ? lastAdded : null;

  return (
    <Card style={{ gap: spacing.md }}>
      <View accessible accessibilityLabel={progress.goalMl ? t('hydration.totalOfGoalA11y', { total, goal: formatLitres(progress.goalMl, lang) }) : t('hydration.totalA11y', { total })}>
        <AppText variant="caption" tone="secondary">
          {t('hydration.title')}
        </AppText>
        <AppText variant="metric" tabular>
          {progress.goalMl ? t('hydration.totalOfGoal', { total, goal: formatLitres(progress.goalMl, lang) }) : total}
        </AppText>
      </View>
      {day.error ? (
        <AppText variant="caption" tone="danger">
          {t('errors.database')}
        </AppText>
      ) : null}
      {progress.fraction != null ? (
        <>
          <WaterBar fraction={progress.fraction} label={t('hydration.progressA11y', { percent: Math.round(progress.fraction * 100) })} />
          <AppText variant="caption" tone="secondary">
            {progress.reached ? t('hydration.goalReached') : t('hydration.remaining', { amount: formatLitres(progress.remainingMl ?? 0, lang) })}
          </AppText>
        </>
      ) : (
        <AppText variant="caption" tone="secondary">
          {t('hydration.noGoal')}
        </AppText>
      )}
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {QUICK_AMOUNTS_ML.map((ml, i) => (
          <View key={ml} style={{ flex: 1 }}>
            <Button
              label={t('hydration.quickLabel', { ml })}
              accessibilityLabel={t('hydration.quickA11y', { what: t(`hydration.quick.${QUICK_KEYS[i]}`), ml })}
              icon="add"
              variant="secondary"
              fullWidth
              onPress={() => void onAdd(ml)}
            />
          </View>
        ))}
      </View>
      {undo ? (
        <Button
          label={t('hydration.undo', { ml: undo.ml })}
          accessibilityLabel={t('hydration.undoA11y', { ml: undo.ml })}
          icon="arrow-undo-outline"
          variant="ghost"
          onPress={() => void onUndo()}
        />
      ) : null}
      {showDetails ? (
        <Button
          label={t('hydration.open')}
          icon="water-outline"
          variant="ghost"
          onPress={() => router.push({ pathname: '/hydration', params: { date } })}
        />
      ) : null}
    </Card>
  );
}
