import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Linking, Switch, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Chip, FeatureRow, SectionHeader, StackScreen, TextField } from '@/components/ui';
import { useHabitStore } from '@/features/habits/state/habitStore';
import { clockFromMinutes, minutesFromClock } from '@/features/onboarding/domain/dailyRoutine';
import { plannedDays, validateWaterWindow, WATER_EVERY_OPTIONS, waterTimes, type WaterWindowError } from '@/features/reminders/domain/reminders';
import { useRemindersStore } from '@/features/reminders/state/remindersStore';
import { weekdayName } from '@/features/routines/components/weekdayLabels';
import { useRoutineStore } from '@/features/routines/state/routineStore';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * Gentle local reminders: water during the day, planned workouts and each habit at its own time. They fire at
 * the times chosen here and never say anything about what was or was not done.
 */
export default function RemindersScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const water = useRemindersStore((s) => s.water);
  const workout = useRemindersStore((s) => s.workout);
  const setWorkout = useRemindersStore((s) => s.setWorkout);
  const pantry = useRemindersStore((s) => s.pantry);
  const setPantry = useRemindersStore((s) => s.setPantry);
  const weekly = useRemindersStore((s) => s.weekly);
  const setWeekly = useRemindersStore((s) => s.setWeekly);
  const routines = useRoutineStore((s) => s.routines);
  const routinesLoaded = useRoutineStore((s) => s.loaded);
  const refreshRoutines = useRoutineStore((s) => s.refresh);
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
    void refreshRoutines();
    void refreshPermission();
    // Re-check when coming back from the system settings app.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshPermission();
    });
    return () => sub.remove();
  }, [refreshHabits, refreshRoutines, refreshPermission]);

  const anyOn = water.enabled || workout.enabled || pantry.enabled || weekly.enabled || Object.keys(habitTimes).length > 0;
  const days = plannedDays(routines);
  const dayName = (index: number) => weekdayName(index, i18n.language, 'short');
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
          trackColor={{ true: colors.accent, false: colors.surfaceHighlight }}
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

      <SectionHeader title={t('reminders.workoutTitle')} />
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <AppText variant="bodyStrong">{t('reminders.workoutToggle')}</AppText>
          <AppText variant="caption" tone="secondary">
            {workout.enabled && days.length > 0 ? t('reminders.workoutAt', { time: clockFromMinutes(workout.minutes), days: days.map((d) => dayName(d.index)).join(', ') }) : t('reminders.workoutHint')}
          </AppText>
        </View>
        <Switch
          accessibilityLabel={t('reminders.workoutToggle')}
          value={workout.enabled}
          onValueChange={(v) => void setWorkout({ enabled: v })}
          trackColor={{ true: colors.accent, false: colors.surfaceHighlight }}
        />
      </Card>
      {workout.enabled ? (
        <>
          <WorkoutTimeForm key={workout.minutes} minutes={workout.minutes} />
          {routinesLoaded && days.length === 0 ? (
            <Card style={{ gap: spacing.sm }}>
              <AppText variant="body" tone="secondary">
                {t('reminders.workoutNoDays')}
              </AppText>
              <Button label={t('reminders.workoutGoToGym')} icon="barbell-outline" variant="ghost" onPress={() => router.push('/gym')} />
            </Card>
          ) : days.length > 0 ? (
            <Card style={{ paddingVertical: 0 }} testID="workout-reminder-days">
              {days.map((d, i) => (
                <View
                  key={d.index}
                  accessible
                  style={{ flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: i === days.length - 1 ? 0 : 1, borderBottomColor: colors.border }}
                >
                  <AppText variant="caption" style={{ width: 40, fontWeight: '700' }}>
                    {dayName(d.index)}
                  </AppText>
                  <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
                    {d.names.join(', ')}
                  </AppText>
                </View>
              ))}
            </Card>
          ) : null}
        </>
      ) : null}
      <AppText variant="caption" tone="secondary">
        {t('reminders.workoutNote')}
      </AppText>

      <SectionHeader title={t('reminders.pantryTitle')} />
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <AppText variant="bodyStrong">{t('reminders.pantryToggle')}</AppText>
          <AppText variant="caption" tone="secondary">
            {pantry.enabled ? t('reminders.pantryAt', { time: clockFromMinutes(pantry.minutes) }) : t('reminders.pantryHint')}
          </AppText>
        </View>
        <Switch
          accessibilityLabel={t('reminders.pantryToggle')}
          value={pantry.enabled}
          onValueChange={(v) => void setPantry({ enabled: v })}
          trackColor={{ true: colors.accent, false: colors.surfaceHighlight }}
        />
      </Card>
      {pantry.enabled ? <ReminderTimeForm key={pantry.minutes} minutes={pantry.minutes} label={t('reminders.pantryTime')} placeholder="10:00" onSave={(m) => void setPantry({ minutes: m })} /> : null}
      <AppText variant="caption" tone="secondary">
        {t('reminders.pantryNote')}
      </AppText>

      <SectionHeader title={t('reminders.weeklyTitle')} />
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <AppText variant="bodyStrong">{t('reminders.weeklyToggle')}</AppText>
          <AppText variant="caption" tone="secondary">
            {weekly.enabled ? t('reminders.weeklyAt', { day: weekdayName(weekly.weekday, i18n.language, 'long'), time: clockFromMinutes(weekly.minutes) }) : t('reminders.weeklyHint')}
          </AppText>
        </View>
        <Switch
          accessibilityLabel={t('reminders.weeklyToggle')}
          value={weekly.enabled}
          onValueChange={(v) => void setWeekly({ enabled: v })}
          trackColor={{ true: colors.accent, false: colors.surfaceHighlight }}
        />
      </Card>
      {weekly.enabled ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {[0, 1, 2, 3, 4, 5, 6].map((d) => (
              <Chip key={d} label={weekdayName(d, i18n.language, 'short')} accessibilityLabel={weekdayName(d, i18n.language, 'long')} selected={weekly.weekday === d} onPress={() => void setWeekly({ weekday: d })} />
            ))}
          </View>
          <ReminderTimeForm key={weekly.minutes} minutes={weekly.minutes} label={t('reminders.weeklyTime')} placeholder="09:00" onSave={(m) => void setWeekly({ minutes: m })} />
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

/** Time of the workout reminder; remounted (via key) after a save so it shows the stored value. */
function WorkoutTimeForm({ minutes }: { minutes: number }) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const setWorkout = useRemindersStore((s) => s.setWorkout);
  const [text, setText] = useState(clockFromMinutes(minutes));
  const [error, setError] = useState<'empty' | 'invalid' | null>(null);
  const dirty = text !== clockFromMinutes(minutes);
  const onSave = () => {
    const m = minutesFromClock(text);
    if (m == null) return setError('empty');
    if (m === 'invalid') return setError('invalid');
    void setWorkout({ minutes: m });
  };
  return (
    <View style={{ gap: spacing.sm }}>
      <TextField
        label={t('reminders.workoutTime')}
        value={text}
        onChangeText={(v) => {
          setText(v);
          setError(null);
        }}
        placeholder="18:00"
        keyboardType="numbers-and-punctuation"
        maxLength={5}
        accessibilityLabel={t('reminders.workoutTime')}
        error={error ? t(`reminders.error.workout_${error}`) : null}
      />
      {dirty ? <Button label={t('reminders.saveTime')} variant="secondary" onPress={onSave} /> : null}
    </View>
  );
}

/** A single reminder time; remounted (via key) after a save so it shows the stored value. */
function ReminderTimeForm({ minutes, label, placeholder, onSave }: { minutes: number; label: string; placeholder: string; onSave: (minutes: number) => void }) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const [text, setText] = useState(clockFromMinutes(minutes));
  const [error, setError] = useState<'empty' | 'invalid' | null>(null);
  const dirty = text !== clockFromMinutes(minutes);
  const save = () => {
    const m = minutesFromClock(text);
    if (m == null) return setError('empty');
    if (m === 'invalid') return setError('invalid');
    onSave(m);
  };
  return (
    <View style={{ gap: spacing.sm }}>
      <TextField
        label={label}
        value={text}
        onChangeText={(v) => {
          setText(v);
          setError(null);
        }}
        placeholder={placeholder}
        keyboardType="numbers-and-punctuation"
        maxLength={5}
        accessibilityLabel={label}
        error={error ? t(`reminders.error.workout_${error}`) : null}
      />
      {dirty ? <Button label={t('reminders.saveTime')} variant="secondary" onPress={save} /> : null}
    </View>
  );
}

