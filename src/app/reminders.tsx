import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Linking, Switch, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Chip, FeatureRow, SectionHeader, StackScreen, TextField } from '@/components/ui';
import { useHabitStore } from '@/features/habits/state/habitStore';
import { clockFromMinutes, minutesFromClock } from '@/features/onboarding/domain/dailyRoutine';
import { validateWaterWindow, WATER_EVERY_OPTIONS, waterTimes, type WaterWindowError } from '@/features/reminders/domain/reminders';
import { useRemindersStore } from '@/features/reminders/state/remindersStore';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * Gentle local reminders: water during the day and each habit at its own time. They fire at
 * the times chosen here and never say anything about what was or was not done.
 */
export default function RemindersScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const water = useRemindersStore((s) => s.water);
  const habitTimes = useRemindersStore((s) => s.habitTimes);
  const permission = useRemindersStore((s) => s.permission);
  const skipped = useRemindersStore((s) => s.skippedHabitIds);
  const error = useRemindersStore((s) => s.error);
  const setWater = useRemindersStore((s) => s.setWater);
  const refreshPermission = useRemindersStore((s) => s.refreshPermission);
  const habits = useHabitStore((s) => s.habits);
  const habitsLoaded = useHabitStore((s) => s.loaded);
  const refreshHabits = useHabitStore((s) => s.refresh);

  useEffect(() => {
    void refreshHabits();
    void refreshPermission();
    // Re-check when coming back from the system settings app.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshPermission();
    });
    return () => sub.remove();
  }, [refreshHabits, refreshPermission]);

  const anyOn = water.enabled || Object.keys(habitTimes).length > 0;
  const everyLabel = (m: number) => (m % 60 === 0 ? t('reminders.everyHours', { count: m / 60 }) : t('reminders.everyHoursMinutes', { hours: Math.floor(m / 60), minutes: m % 60 }));
  const times = waterTimes(water).map(clockFromMinutes);

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
      <AppText variant="body" tone="secondary">
        {t('reminders.intro')}
      </AppText>

      {permission === 'unsupported' ? (
        <Card>
          <AppText variant="body" tone="secondary">
            {t('reminders.unsupported')}
          </AppText>
        </Card>
      ) : anyOn && permission === 'denied' ? (
        <Card style={{ gap: spacing.sm }}>
          <AppText variant="body">{t('reminders.denied')}</AppText>
          <FeatureRow icon="settings-outline" title={t('settings.openSystemSettings')} onPress={() => void Linking.openSettings()} />
        </Card>
      ) : null}
      {error ? (
        <AppText variant="caption" tone="danger">
          {t('reminders.scheduleError')}
        </AppText>
      ) : null}

      <SectionHeader title={t('reminders.waterTitle')} />
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <AppText variant="bodyStrong">{t('reminders.waterToggle')}</AppText>
          <AppText variant="caption" tone="secondary">
            {water.enabled ? t('reminders.waterAt', { times: times.join(', ') }) : t('reminders.waterHint')}
          </AppText>
        </View>
        <Switch
          accessibilityLabel={t('reminders.waterToggle')}
          value={water.enabled}
          onValueChange={(v) => void setWater({ enabled: v })}
          trackColor={{ true: colors.accent, false: colors.border }}
        />
      </Card>
      {water.enabled ? (
        <>
          <WaterWindowForm key={`${water.startMinutes}-${water.endMinutes}`} start={water.startMinutes} end={water.endMinutes} />
          <View style={{ gap: spacing.sm }}>
            <AppText variant="caption" tone="secondary">
              {t('reminders.every')}
            </AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {WATER_EVERY_OPTIONS.map((m) => (
                <Chip
                  key={m}
                  label={everyLabel(m)}
                  accessibilityLabel={t('reminders.everyA11y', { value: everyLabel(m) })}
                  selected={water.everyMinutes === m}
                  onPress={() => void setWater({ everyMinutes: m })}
                />
              ))}
            </View>
          </View>
        </>
      ) : null}

      <SectionHeader title={t('reminders.habitsTitle')} />
      {habitsLoaded && habits.length === 0 ? (
        <Card style={{ gap: spacing.sm }}>
          <AppText variant="body" tone="secondary">
            {t('reminders.noHabits')}
          </AppText>
          <Button label={t('habits.new')} icon="add" variant="ghost" onPress={() => router.push('/habit-edit')} />
        </Card>
      ) : (
        <Card style={{ paddingVertical: 0 }}>
          {habits.map((h, i) => {
            const m = habitTimes[h.id];
            const value = h.paused
              ? t('reminders.habitPaused')
              : m == null
                ? t('reminders.habitNone')
                : skipped.includes(h.id)
                  ? t('reminders.habitSkipped', { time: clockFromMinutes(m) })
                  : t('reminders.habitAt', { time: clockFromMinutes(m) });
            return (
              <View key={h.id} style={{ borderBottomWidth: i === habits.length - 1 ? 0 : 1, borderBottomColor: colors.border }}>
                <FeatureRow
                  icon={h.icon}
                  title={h.name}
                  description={value}
                  accessibilityLabel={`${h.name}: ${value}`}
                  onPress={() => router.push({ pathname: '/habit-edit', params: { id: h.id } })}
                />
              </View>
            );
          })}
        </Card>
      )}
      <AppText variant="caption" tone="secondary">
        {t('reminders.habitsHint')}
      </AppText>
      <AppText variant="caption" tone="secondary">
        {t('reminders.deviceOnly')}
      </AppText>
    </StackScreen>
  );
}

/** Start and end of the water window; remounted (via key) after a save so it shows the stored values. */
function WaterWindowForm({ start, end }: { start: number; end: number }) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const setWater = useRemindersStore((s) => s.setWater);
  const [startText, setStartText] = useState(clockFromMinutes(start));
  const [endText, setEndText] = useState(clockFromMinutes(end));
  const [errors, setErrors] = useState<WaterWindowError[]>([]);
  const err = (keys: WaterWindowError[]) => {
    const e = errors.find((x) => keys.includes(x));
    return e ? t(`reminders.error.${e}`) : null;
  };
  const dirty = startText !== clockFromMinutes(start) || endText !== clockFromMinutes(end);
  const onSave = () => {
    const v = validateWaterWindow(minutesFromClock(startText), minutesFromClock(endText));
    if (!v.ok) return setErrors(v.errors);
    void setWater({ startMinutes: v.startMinutes, endMinutes: v.endMinutes });
  };
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <TextField
            label={t('reminders.from')}
            value={startText}
            onChangeText={(v) => {
              setStartText(v);
              setErrors([]);
            }}
            placeholder="10:00"
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            accessibilityLabel={t('reminders.from')}
            error={err(['startEmpty', 'startInvalid'])}
          />
        </View>
        <View style={{ flex: 1 }}>
          <TextField
            label={t('reminders.to')}
            value={endText}
            onChangeText={(v) => {
              setEndText(v);
              setErrors([]);
            }}
            placeholder="20:00"
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            accessibilityLabel={t('reminders.to')}
            error={err(['endEmpty', 'endInvalid', 'endNotAfterStart'])}
          />
        </View>
      </View>
      {dirty ? <Button label={t('reminders.saveWindow')} variant="secondary" onPress={onSave} /> : null}
    </View>
  );
}
