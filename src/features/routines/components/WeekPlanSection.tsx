import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Icon } from '@/components/ui';
import { useStartRoutine } from '@/features/workouts/state/useStartWorkout';
import { notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';

import type { WeekPlanDay } from '../domain/weekdays';
import { weekdayName } from './weekdayLabels';

/**
 * This week, Monday → Sunday: planned routines per day with a "done" mark.
 * Missed days are shown as they are, never as failures (FITGYMNESS_MASTER §5.10).
 */
export function WeekPlanSection({ plan, hasPlan, workoutActive }: { plan: WeekPlanDay[]; hasPlan: boolean; workoutActive: boolean }) {
  const { t, i18n } = useTranslation();
  const { colors, radii, spacing } = useTheme();
  const startRoutine = useStartRoutine();

  if (!hasPlan) {
    return (
      <Card style={{ gap: spacing.xs }}>
        <AppText variant="bodyStrong">{t('weekPlan.noPlanTitle')}</AppText>
        <AppText variant="caption" tone="secondary">
          {t('weekPlan.noPlanBody')}
        </AppText>
      </Card>
    );
  }

  const onStart = async (id: string) => {
    const result = await startRoutine(id);
    if (result === 'busy') notify(t('routines.busyTitle'), t('routines.busyBody'));
    if (result === 'failed') notify(t('routines.startFailedTitle'), t('errors.database'));
  };

  return (
    <Card style={{ gap: spacing.xs, paddingVertical: spacing.sm }}>
      {plan.map((day) => {
        const dayName = weekdayName(day.index, i18n.language, 'long');
        const summary =
          day.routines.length === 0
            ? t('weekPlan.dayRest')
            : day.routines.map((r) => (r.done ? t('weekPlan.doneLabel', { name: r.name }) : t('weekPlan.plannedLabel', { name: r.name }))).join(', ');
        return (
          <View
            key={day.dateKey}
            style={{
              flexDirection: 'row',
              alignItems: 'flex-start',
              gap: spacing.md,
              paddingVertical: spacing.sm,
              paddingHorizontal: spacing.sm,
              borderRadius: radii.md,
              backgroundColor: day.isToday ? colors.accentMuted : 'transparent',
            }}
          >
            <View
              accessible
              accessibilityLabel={`${day.isToday ? `${t('weekPlan.today')}, ` : ''}${t('weekPlan.dayLabel', { day: dayName, summary })}`}
              style={{ width: 44, paddingTop: 2 }}
            >
              <AppText variant="caption" tone={day.isToday ? 'accent' : 'secondary'} style={{ fontWeight: '800' }}>
                {weekdayName(day.index, i18n.language, 'short').toUpperCase()}
              </AppText>
              <AppText variant="caption" tone="secondary">
                {Number(day.dateKey.slice(8))}
              </AppText>
            </View>
            <View style={{ flex: 1, gap: spacing.xs }}>
              {day.routines.length === 0 ? (
                <AppText variant="body" tone="secondary" importantForAccessibility="no" accessibilityElementsHidden>
                  {day.trained ? t('weekPlan.trainedExtra') : t('weekPlan.rest')}
                </AppText>
              ) : (
                day.routines.map((r) => (
                  <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 28 }}>
                    <AppText variant="body" style={{ flex: 1 }} numberOfLines={1} importantForAccessibility="no" accessibilityElementsHidden>
                      {r.name}
                    </AppText>
                    {r.done ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }} importantForAccessibility="no" accessibilityElementsHidden>
                        <Icon name="checkmark-circle" size={20} color={colors.accentText} />
                        <AppText variant="caption" tone="accent" style={{ fontWeight: '700' }}>
                          {t('weekPlan.done')}
                        </AppText>
                      </View>
                    ) : day.isToday && !workoutActive ? (
                      <Button
                        label={t('routines.start')}
                        icon="play"
                        accessibilityLabel={t('routines.startNamed', { name: r.name })}
                        onPress={() => void onStart(r.id)}
                      />
                    ) : null}
                  </View>
                ))
              )}
            </View>
          </View>
        );
      })}
    </Card>
  );
}
