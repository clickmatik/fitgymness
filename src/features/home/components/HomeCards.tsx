import { router } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Icon, type IconName } from '@/components/ui';
import { HabitDayList } from '@/features/habits/components/HabitDayList';
import { useHabitDay } from '@/features/habits/state/useHabitDay';
import { WaterCard } from '@/features/hydration/components/WaterCard';
import { formatSleepDuration } from '@/features/sleep/components/format';
import { durationOf } from '@/features/sleep/domain/sleep';
import { useSleepNights } from '@/features/sleep/state/sleepStore';
import { DayTotalsCard } from '@/features/nutrition/components/DayTotalsCard';
import { localDateKey, mealForTime } from '@/features/nutrition/domain/dates';
import { sumNutrients } from '@/features/nutrition/domain/nutrients';
import { useFoodSearchStore } from '@/features/nutrition/state/foodSearchStore';
import { useNutritionGoalsStore } from '@/features/nutrition/state/nutritionGoalsStore';
import { useTodayDiary } from '@/features/nutrition/state/useTodayDiary';
import { pendingToday } from '@/features/routines/domain/weekdays';
import { useRoutineStore } from '@/features/routines/state/routineStore';
import { useWeekPlan } from '@/features/routines/state/useWeekPlan';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { ActiveWorkoutBanner } from '@/features/workouts/components/ActiveWorkoutBanner';
import { WeekStrip } from '@/features/workouts/components/WeekStrip';
import { useStartRoutine, useStartWorkout } from '@/features/workouts/state/useStartWorkout';
import { useWorkoutStore } from '@/features/workouts/state/workoutStore';
import { notify } from '@/lib/dialogs';
import { formatDuration, secondsBetween } from '@/lib/time';
import { formatWeight } from '@/lib/units';
import { useTheme } from '@/theme/ThemeProvider';

const MAX_ROUTINE_SHORTCUTS = 3;

function CardTitle({ children }: { children: string }) {
  return (
    <AppText variant="overline" tone="secondary" uppercase accessibilityRole="header">
      {children}
    </AppText>
  );
}

/** Next action: resume the active workout, or start a free one or one of the latest routines. */
export function WorkoutCard() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const active = useWorkoutStore((s) => s.active);
  const routines = useRoutineStore((s) => s.routines);
  const routinesLoaded = useRoutineStore((s) => s.loaded);
  const startWorkout = useStartWorkout();
  const startRoutine = useStartRoutine();
  const { plan } = useWeekPlan();

  useEffect(() => {
    if (!routinesLoaded) void useRoutineStore.getState().refresh();
  }, [routinesLoaded]);

  if (active) return <ActiveWorkoutBanner />;
  const onStartRoutine = async (id: string) => {
    const result = await startRoutine(id);
    if (result === 'busy') notify(t('routines.busyTitle'), t('routines.busyBody'));
    if (result === 'failed') notify(t('routines.startFailedTitle'), t('errors.database'));
  };
  const today = plan.find((d) => d.isToday);
  const todayPending = pendingToday(plan);
  const todayAllDone = !!today && today.routines.length > 0 && todayPending.length === 0;
  const planned = new Set(todayPending.map((r) => r.id));
  const shortcuts = [...routines]
    .filter((r) => !planned.has(r.id))
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
    .slice(0, Math.max(0, MAX_ROUTINE_SHORTCUTS - todayPending.length));
  return (
    <Card style={{ gap: spacing.md }}>
      <CardTitle>{t('home.todayWorkout')}</CardTitle>
      {todayPending.map((r) => (
        <Button
          key={r.id}
          label={t('weekPlan.todayRoutine', { name: r.name })}
          icon="play"
          size="lg"
          accessibilityHint={t('home.startRoutineHint')}
          onPress={() => void onStartRoutine(r.id)}
        />
      ))}
      {todayAllDone ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Icon name="checkmark-circle" size={20} color={colors.accentText} />
          <AppText variant="body" style={{ flex: 1 }}>
            {t('weekPlan.todayDone')}
          </AppText>
        </View>
      ) : null}
      <Button
        label={t('home.startWorkout')}
        icon={todayPending.length > 0 ? 'add' : 'play'}
        size="lg"
        variant={todayPending.length > 0 ? 'secondary' : 'primary'}
        onPress={() => void startWorkout()}
      />
      {shortcuts.map((r) => (
        <Button
          key={r.id}
          label={t('home.startRoutine', { name: r.name })}
          icon="list-outline"
          variant="secondary"
          accessibilityHint={t('home.startRoutineHint')}
          onPress={() => void onStartRoutine(r.id)}
        />
      ))}
    </Card>
  );
}

/** Today's diary totals (or only a count in wellbeing mode). Never shows numbers that were not logged. */
export function NutritionTodayCard() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const wellbeingMode = useSettingsStore((s) => s.wellbeingMode);
  const targets = useNutritionGoalsStore((s) => s.targets);
  const today = useTodayDiary();
  const openDiary = () => router.push('/nutrition');

  return (
    <View style={{ gap: spacing.sm }}>
      <CardTitle>{t('home.nutritionToday')}</CardTitle>
      {today.error ? (
        <AppText variant="caption" tone="danger">
          {t('home.loadError')}
        </AppText>
      ) : !today.loaded ? null : today.entries.length === 0 ? (
        <Card style={{ gap: spacing.md }}>
          <AppText variant="body" tone="secondary">
            {t('home.nutritionEmpty')}
          </AppText>
          <Button
            label={t('home.quickManualLabel')}
            icon="add"
            variant="secondary"
            onPress={() => router.push({ pathname: '/diary-entry', params: { date: today.date, meal: mealForTime(new Date()) } })}
          />
        </Card>
      ) : wellbeingMode ? (
        <Card style={{ gap: spacing.md }}>
          <AppText variant="body">{t('home.nutritionWellbeing', { count: today.entries.length })}</AppText>
          <Button label={t('home.openDiary')} icon="restaurant-outline" variant="ghost" onPress={openDiary} />
        </Card>
      ) : (
        <>
          <DayTotalsCard totals={sumNutrients(today.entries)} targets={targets} onSetGoals={() => router.push('/nutrition-calculator')} />
          <Button label={t('home.openDiary')} icon="restaurant-outline" variant="ghost" onPress={openDiary} />
        </>
      )}
    </View>
  );
}

/** Today's water: total, goal progress and quick-add buttons (real logs only). */
export function WaterTodayCard() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const today = localDateKey(new Date());
  return (
    <View style={{ gap: spacing.sm }}>
      <CardTitle>{t('home.waterToday')}</CardTitle>
      <WaterCard date={today} />
    </View>
  );
}

/** Today's habits as checkboxes; only real marks, nothing shown as missed. */
export function HabitsTodayCard() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const day = useHabitDay(localDateKey(new Date()));
  return (
    <View style={{ gap: spacing.sm }}>
      <CardTitle>{t('home.habitsToday')}</CardTitle>
      {day.error ? (
        <AppText variant="caption" tone="danger">
          {t('home.loadError')}
        </AppText>
      ) : !day.loaded ? null : !day.hasHabits ? (
        <Card style={{ gap: spacing.md }}>
          <AppText variant="body" tone="secondary">
            {t('habits.none')}
          </AppText>
          <Button label={t('habits.new')} icon="add" variant="secondary" onPress={() => router.push('/habit-edit')} />
        </Card>
      ) : (
        <>
          <HabitDayList day={day} />
          <Button label={t('home.openHabits')} icon="checkbox-outline" variant="ghost" onPress={() => router.push('/habits')} />
        </>
      )}
    </View>
  );
}

/** Last night as the user logged it (time in bed and how it felt), or a prompt to log it. */
export function SleepCard() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const today = localDateKey(new Date());
  const night = useSleepNights(today, 1);
  const log = night.logs[0] ?? null;
  const open = () => router.push({ pathname: '/sleep', params: { date: today } });
  return (
    <View style={{ gap: spacing.sm }}>
      <CardTitle>{t('home.sleepLastNight')}</CardTitle>
      {night.error ? (
        <AppText variant="caption" tone="danger">
          {t('home.loadError')}
        </AppText>
      ) : !night.loaded && !log ? null : (
        <Card style={{ gap: spacing.md }}>
          {log ? (
            <View accessible>
              <AppText variant="metric" tabular>
                {formatSleepDuration(durationOf(log), t)}
              </AppText>
              <AppText variant="caption" tone="secondary">
                {log.quality ? t('home.sleepInBedQuality', { quality: t(`sleep.quality.${log.quality}`) }) : t('home.sleepInBed')}
              </AppText>
            </View>
          ) : (
            <AppText variant="body" tone="secondary">
              {t('home.sleepEmpty')}
            </AppText>
          )}
          <Button label={log ? t('home.sleepEdit') : t('home.sleepLog')} icon="moon-outline" variant={log ? 'ghost' : 'secondary'} onPress={open} />
        </Card>
      )}
    </View>
  );
}

function QuickAction({ icon, label, accessibilityLabel, onPress }: { icon: IconName; label: string; accessibilityLabel: string; onPress: () => void }) {
  const { colors, spacing, radii } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 72,
        backgroundColor: colors.surface,
        borderRadius: radii.lg,
        paddingVertical: spacing.lg,
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.sm,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon name={icon} color={colors.accentText} size={24} />
      <AppText variant="caption" align="center" numberOfLines={1}>
        {label}
      </AppText>
    </Pressable>
  );
}

/** Real logging shortcuts for today: manual entry, Ciqual basic foods, barcode. */
export function QuickLogCard() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const params = () => ({ date: localDateKey(new Date()), meal: mealForTime(new Date()) });
  return (
    <View style={{ gap: spacing.sm }}>
      <CardTitle>{t('home.quickLog')}</CardTitle>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <QuickAction
          icon="create-outline"
          label={t('home.quickManual')}
          accessibilityLabel={t('home.quickManualLabel')}
          onPress={() => router.push({ pathname: '/diary-entry', params: params() })}
        />
        <QuickAction
          icon="leaf-outline"
          label={t('home.quickBasic')}
          accessibilityLabel={t('home.quickBasicLabel')}
          onPress={() => router.push({ pathname: '/basic-foods', params: params() })}
        />
        <QuickAction
          icon="barcode-outline"
          label={t('home.quickScan')}
          accessibilityLabel={t('home.quickScanLabel')}
          onPress={() => {
            useFoodSearchStore.getState().resetLookup();
            router.push({ pathname: '/barcode-scan', params: params() });
          }}
        />
      </View>
    </View>
  );
}

export function WeekCard() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const weekDates = useWorkoutStore((s) => s.weekDates);
  return (
    <Card style={{ gap: spacing.md }}>
      <CardTitle>{t('home.weeklyConsistency')}</CardTitle>
      <WeekStrip dates={weekDates} />
      <AppText variant="caption" tone="secondary">
        {t('home.sessionsThisWeek', { count: weekDates.length })}
      </AppText>
      <Button label={t('weekSummary.open')} icon="calendar-outline" variant="ghost" onPress={() => router.push('/week-summary')} />
    </Card>
  );
}

/** Summary of the latest completed workout (volume hidden in wellbeing mode). */
export function LastWorkoutCard() {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const last = useWorkoutStore((s) => s.history[0]);
  const unit = useSettingsStore((s) => s.weightUnit);
  const wellbeingMode = useSettingsStore((s) => s.wellbeingMode);
  if (!last) {
    return (
      <Card style={{ gap: spacing.sm }}>
        <CardTitle>{t('home.lastWorkout')}</CardTitle>
        <AppText variant="body" tone="secondary">
          {t('home.noLastWorkout')}
        </AppText>
      </Card>
    );
  }
  const date = new Intl.DateTimeFormat(i18n.language, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(last.startedAt));
  const parts = [
    last.endedAt ? formatDuration(secondsBetween(last.startedAt, last.endedAt)) : null,
    t('home.exercises', { count: last.exerciseCount }),
    t('home.sets', { count: last.setCount }),
    !wellbeingMode && last.volumeKg > 0 ? `${formatWeight(last.volumeKg, unit, i18n.language)} ${unit}` : null,
  ].filter(Boolean);
  return (
    <Card style={{ gap: spacing.xs }}>
      <CardTitle>{t('home.lastWorkout')}</CardTitle>
      <AppText variant="heading">{last.name}</AppText>
      <AppText variant="caption" tone="secondary">
        {date}
      </AppText>
      <AppText variant="body">{parts.join(' · ')}</AppText>
    </Card>
  );
}
