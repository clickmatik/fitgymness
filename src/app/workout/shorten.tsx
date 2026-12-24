import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Chip, EmptyState, StackScreen } from '@/components/ui';
import { exerciseName } from '@/features/exercises/domain/catalog';
import { useExerciseLookup } from '@/features/exercises/state/customExercisesStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { canShorten, SHORTEN_MINUTES, shortenPlan } from '@/features/workouts/domain/shorten';
import { useWorkoutStore } from '@/features/workouts/state/workoutStore';
import { useTheme } from '@/theme/ThemeProvider';

/** "Tengo poco tiempo": trims the pending sets of the active workout to the minutes left. */
export default function ShortenWorkoutScreen() {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const active = useWorkoutStore((s) => s.active);
  const targets = useWorkoutStore((s) => s.targets);
  const shorten = useWorkoutStore((s) => s.shorten);
  const defaultRest = useSettingsStore((s) => s.defaultRestSeconds);
  const getExercise = useExerciseLookup();
  const [minutes, setMinutes] = useState<number>(30);
  const [busy, setBusy] = useState(false);

  const plan = useMemo(
    () => (active ? shortenPlan(active.exercises, minutes, (id) => targets[id]?.restSeconds ?? defaultRest) : null),
    [active, minutes, targets, defaultRest],
  );

  if (!active || !plan || !canShorten(active.exercises)) {
    return (
      <StackScreen>
        <Card style={{ paddingVertical: spacing.xxl }}>
          <EmptyState icon="timer-outline" title={t('shorten.nothingTitle')} body={t('shorten.nothingBody')} />
        </Card>
      </StackScreen>
    );
  }

  const onApply = async () => {
    setBusy(true);
    await shorten(plan.removeSetIds, plan.removeExerciseIds);
    setBusy(false);
    router.back();
  };

  return (
    <StackScreen>
      <AppText variant="body" tone="secondary">
        {t('shorten.intro')}
      </AppText>
      <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
        <AppText variant="overline" tone="secondary" uppercase>
          {t('shorten.howLong')}
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {SHORTEN_MINUTES.map((m) => (
            <Chip key={m} label={t('shorten.minutes', { count: m })} selected={minutes === m} onPress={() => setMinutes(m)} />
          ))}
        </View>
      </View>

      <Card style={{ gap: spacing.sm }} testID="shorten-plan">
        <AppText variant="bodyStrong">{t('shorten.estimate', { before: plan.minutesBefore, after: plan.minutesAfter })}</AppText>
        {plan.changes.length === 0 ? (
          <AppText variant="body" tone="secondary">
            {t('shorten.fits')}
          </AppText>
        ) : (
          plan.changes.map((c) => {
            const name = exerciseName(getExercise(c.exerciseId), i18n.language);
            return (
              <AppText key={c.workoutExerciseId} variant="body" tone="secondary">
                {c.after === 0 ? t('shorten.dropped', { name }) : t('shorten.change', { name, before: c.before, after: c.after })}
              </AppText>
            );
          })
        )}
        <AppText variant="caption" tone="tertiary">
          {t('shorten.note')}
        </AppText>
      </Card>

      <Button
        label={t('shorten.apply')}
        icon="timer-outline"
        size="lg"
        fullWidth
        disabled={plan.changes.length === 0}
        loading={busy}
        onPress={() => void onApply()}
      />
    </StackScreen>
  );
}
