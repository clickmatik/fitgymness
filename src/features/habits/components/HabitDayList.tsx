import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Card, Icon } from '@/components/ui';
import { notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

import { dayProgress } from '../domain/habits';
import { useHabitStore } from '../state/habitStore';
import type { HabitDay } from '../state/useHabitDay';

/**
 * The day's habits as checkboxes. Shows what was done (today and this week) and never
 * marks anything as missed.
 */
export function HabitDayList({ day, header }: { day: HabitDay; header?: ReactNode }) {
  const { t } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  const setDone = useHabitStore((s) => s.setDone);
  const progress = dayProgress(day.items);

  const toggle = async (id: string, done: boolean) => {
    if (!(await setDone(id, day.date, done))) notify(t('habits.saveFailedTitle'), t('errors.database'));
  };

  if (day.items.length === 0) {
    return (
      <Card style={{ gap: spacing.md }}>
        {header}
        <AppText variant="body" tone="secondary">
          {day.hasHabits ? t('habits.nothingToday') : t('habits.none')}
        </AppText>
      </Card>
    );
  }

  return (
    <Card style={{ gap: spacing.xs }}>
      {header}
      <AppText variant="caption" tone="secondary" accessibilityLiveRegion="polite">
        {t('habits.dayProgress', { done: progress.done, total: progress.total })}
      </AppText>
      {day.items.map(({ habit, done, extra }) => {
        const week = day.week.get(habit.id);
        const sub = extra
          ? t('habits.extra')
          : week && week.planned > 0
            ? t('habits.weekCount', { done: Math.min(week.done, week.planned), planned: week.planned })
            : null;
        return (
          <Pressable
            key={habit.id}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: done }}
            aria-checked={done}
            accessibilityLabel={habit.name}
            accessibilityHint={sub ?? undefined}
            onPress={() => void toggle(habit.id, !done)}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
              minHeight: touchTarget + 8,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <View
              style={{
                width: 28,
                height: 28,
                borderRadius: radii.sm,
                borderWidth: 2,
                borderColor: done ? colors.accent : colors.borderStrong,
                backgroundColor: done ? colors.accent : 'transparent',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {done ? <Icon name="checkmark" size={18} color={colors.textOnAccent} /> : null}
            </View>
            <Icon name={habit.icon} size={22} color={done ? colors.accentText : colors.textSecondary} />
            <View style={{ flex: 1 }}>
              <AppText variant="bodyStrong">{habit.name}</AppText>
              {sub ? (
                <AppText variant="caption" tone="secondary">
                  {sub}
                </AppText>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </Card>
  );
}
