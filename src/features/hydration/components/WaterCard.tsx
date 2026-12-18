import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Icon, ProgressBar, ProgressRing } from '@/components/ui';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';

import { QUICK_AMOUNTS_ML, waterProgress } from '../domain/hydration';
import { useHydrationStore } from '../state/hydrationStore';
import { useWaterDay } from '../state/useWater';
import { formatLitres } from './format';

export function WaterBar({ fraction, label }: { fraction: number; label: string }) {
  const { colors } = useTheme();
  return <ProgressBar fraction={fraction} color={colors.water} accessibilityLabel={label} />;
}

const QUICK_KEYS = ['glass', 'can', 'bottle'] as const;

/**
 * Water for one day: total, progress to the user's goal (if any) and quick-add buttons.
 * `showDetails` adds a link to the full hydration screen.
 */
export function WaterCard({ date, showDetails = true, header }: { date: string; showDetails?: boolean; header?: ReactNode }) {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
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
    <Card style={{ gap: spacing.lg }}>
      {header}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
        <ProgressRing
          fraction={progress.fraction ?? 0}
          size={76}
          strokeWidth={8}
          color={colors.water}
          accessibilityLabel={progress.fraction != null ? t('hydration.progressA11y', { percent: Math.round(progress.fraction * 100) }) : t('hydration.noGoal')}
        >
          <Icon name={progress.reached ? 'checkmark' : 'water'} size={26} color={colors.water} />
        </ProgressRing>
        <View style={{ flex: 1, gap: 2 }} accessible accessibilityLabel={progress.goalMl ? t('hydration.totalOfGoalA11y', { total, goal: formatLitres(progress.goalMl, lang) }) : t('hydration.totalA11y', { total })}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
            <AppText variant="metric" tabular>
              {total}
            </AppText>
            {progress.goalMl ? (
              <AppText variant="caption" tone="tertiary" tabular>
                / {formatLitres(progress.goalMl, lang)}
              </AppText>
            ) : null}
          </View>
          <AppText variant="caption" tone="secondary">
            {progress.goalMl == null
              ? t('hydration.noGoal')
              : progress.reached
                ? t('hydration.goalReached')
                : t('hydration.remaining', { amount: formatLitres(progress.remainingMl ?? 0, lang) })}
          </AppText>
        </View>
      </View>
      {day.error ? (
        <AppText variant="caption" tone="danger">
          {t('errors.database')}
        </AppText>
      ) : null}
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
