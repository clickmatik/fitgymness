import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Icon, IconButton, SectionHeader, StackScreen } from '@/components/ui';
import { HabitDayList } from '@/features/habits/components/HabitDayList';
import { HABITS_MAX } from '@/features/habits/domain/habits';
import { useHabitStore } from '@/features/habits/state/habitStore';
import { useHabitDay } from '@/features/habits/state/useHabitDay';
import { DaySwitcher } from '@/features/nutrition/components/DaySwitcher';
import { addDays, localDateKey } from '@/features/nutrition/domain/dates';
import { weekdayName } from '@/features/routines/components/weekdayLabels';
import { weekdaysOf } from '@/features/routines/domain/weekdays';
import { notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

/** Habits for a day (check them off) and the list to create, edit and order them. */
export default function HabitsScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const [date, setDate] = useState(() => localDateKey(new Date()));
  const day = useHabitDay(date);
  const habits = useHabitStore((s) => s.habits);
  const move = useHabitStore((s) => s.move);

  const daysText = (mask: number) =>
    mask === 127 ? t('habits.everyDay') : weekdaysOf(mask).map((i) => weekdayName(i, i18n.language, 'short')).join(', ');
  const onMove = async (id: string, dir: -1 | 1) => {
    if (!(await move(id, dir))) notify(t('habits.saveFailedTitle'), t('errors.database'));
  };

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
      <DaySwitcher date={date} onShift={(d) => setDate(addDays(date, d))} onToday={() => setDate(localDateKey(new Date()))} />
      {day.error ? (
        <AppText variant="caption" tone="danger">
          {t('errors.database')}
        </AppText>
      ) : null}
      {day.loaded ? <HabitDayList day={day} /> : null}
      <AppText variant="caption" tone="secondary">
        {t('habits.noGuilt')}
      </AppText>

      <SectionHeader title={t('habits.manageTitle')} />
      {habits.length > 0 ? (
        <Card style={{ paddingVertical: 0 }}>
          {habits.map((h, i) => (
            <View
              key={h.id}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                minHeight: 64,
                borderBottomWidth: i === habits.length - 1 ? 0 : 1,
                borderBottomColor: colors.border,
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('habits.editA11y', { name: h.name })}
                onPress={() => router.push({ pathname: '/habit-edit', params: { id: h.id } })}
                style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget, opacity: pressed ? 0.7 : 1 })}
              >
                <Icon name={h.icon} size={22} color={h.paused ? colors.textSecondary : colors.accentText} />
                <View style={{ flex: 1 }}>
                  <AppText variant="bodyStrong" tone={h.paused ? 'secondary' : undefined}>
                    {h.name}
                  </AppText>
                  <AppText variant="caption" tone="secondary">
                    {h.paused ? t('habits.paused') : daysText(h.weekdays)}
                  </AppText>
                </View>
              </Pressable>
              <IconButton
                icon="chevron-up"
                accessibilityLabel={t('habits.moveUp', { name: h.name })}
                disabled={i === 0}
                color={i === 0 ? colors.textTertiary : colors.textPrimary}
                onPress={() => void onMove(h.id, -1)}
              />
              <IconButton
                icon="chevron-down"
                accessibilityLabel={t('habits.moveDown', { name: h.name })}
                disabled={i === habits.length - 1}
                color={i === habits.length - 1 ? colors.textTertiary : colors.textPrimary}
                onPress={() => void onMove(h.id, 1)}
              />
            </View>
          ))}
        </Card>
      ) : null}
      {habits.length >= HABITS_MAX ? (
        <AppText variant="caption" tone="secondary">
          {t('habits.limit', { max: HABITS_MAX })}
        </AppText>
      ) : (
        <Button label={t('habits.new')} icon="add" variant="secondary" onPress={() => router.push('/habit-edit')} />
      )}
      <Button label={t('reminders.title')} icon="notifications-outline" variant="ghost" onPress={() => router.push('/reminders')} />
    </StackScreen>
  );
}
