import { router } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Icon, IconButton } from '@/components/ui';
import { useStartRoutine } from '@/features/workouts/state/useStartWorkout';
import { notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';

import type { RoutineSummary } from '../domain/types';
import { weekdaysOf } from '../domain/weekdays';
import { weekdayName } from './weekdayLabels';

export function RoutineList({ routines, workoutActive }: { routines: RoutineSummary[]; workoutActive: boolean }) {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const startRoutine = useStartRoutine();

  if (routines.length === 0) {
    return (
      <Card style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Icon name="list-outline" size={22} color={colors.accentText} />
          <AppText variant="bodyStrong" style={{ flex: 1 }}>
            {t('routines.emptyTitle')}
          </AppText>
        </View>
        <AppText variant="caption" tone="secondary">
          {t('routines.emptyBody')}
        </AppText>
        <Button label={t('routines.create')} icon="add" variant="secondary" onPress={() => router.push('/routine/edit')} />
      </Card>
    );
  }

  const onStart = async (id: string) => {
    const result = await startRoutine(id);
    if (result === 'busy') notify(t('routines.busyTitle'), t('routines.busyBody'));
    if (result === 'failed') notify(t('routines.startFailedTitle'), t('errors.database'));
  };

  return (
    <View style={{ gap: spacing.md }}>
      {routines.map((r) => (
        <Card key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingRight: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <AppText variant="bodyStrong" numberOfLines={1}>
              {r.name}
            </AppText>
            <AppText variant="caption" tone="secondary">
              {`${t('routines.exerciseCount', { count: r.exerciseCount })} · ${t('routines.setCount', { count: r.setCount })}`}
            </AppText>
            {r.weekdays !== 0 ? (
              <AppText variant="caption" tone="accent" accessibilityLabel={t('weekPlan.plannedDays', { days: weekdaysOf(r.weekdays).map((i) => weekdayName(i, i18n.language, 'long')).join(', ') })}>
                {t('weekPlan.plannedDays', { days: weekdaysOf(r.weekdays).map((i) => weekdayName(i, i18n.language, 'short')).join(' · ') })}
              </AppText>
            ) : null}
          </View>
          <IconButton
            icon="create-outline"
            accessibilityLabel={t('routines.editNamed', { name: r.name })}
            onPress={() => router.push({ pathname: '/routine/edit', params: { id: r.id } })}
          />
          <Button
            label={t('routines.start')}
            icon="play"
            disabled={workoutActive}
            accessibilityLabel={t('routines.startNamed', { name: r.name })}
            onPress={() => void onStart(r.id)}
          />
        </Card>
      ))}
      <Button label={t('routines.create')} icon="add" variant="ghost" onPress={() => router.push('/routine/edit')} />
    </View>
  );
}
