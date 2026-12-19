import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Icon, IconBadge, PressableScale, ProgressRing, SkeletonCard, type IconName } from '@/components/ui';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { useWaterDay } from '@/features/hydration/state/useWater';
import { formatLitres } from '@/features/hydration/components/format';
import { formatAmount } from '@/features/nutrition/components/format';
import { todaySummary, type GoalTile } from '../domain/todaySummary';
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
import { WeekStrip } from '@/features/workouts/components/WeekStrip';
import { achievementText } from '@/content/achievements';
import { PowerLevelBlock, StreakBlock } from '@/features/victory/components/VictoryParts';
import { recentAchievements } from '@/features/victory/domain/achievements';
import { useVictory } from '@/features/victory/state/useVictory';
import { useStartRoutine, useStartWorkout } from '@/features/workouts/state/useStartWorkout';
import { useWorkoutStore } from '@/features/workouts/state/workoutStore';
import { notify } from '@/lib/dialogs';
import { formatDuration, secondsBetween } from '@/lib/time';
import { formatWeight } from '@/lib/units';
import { useTheme } from '@/theme/ThemeProvider';

const MAX_ROUTINE_SHORTCUTS = 3;

/** Header inside a home card: icon, title and an optional text action on the right. */
function CardHeader({ icon, title, action, onAction }: { icon: IconName; title: string; action?: string; onAction?: () => void }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <Icon name={icon} size={16} color={colors.textSecondary} />
      <AppText variant="overline" tone="secondary" uppercase accessibilityRole="header" style={{ flex: 1 }} numberOfLines={1}>
        {title}
      </AppText>
      {action && onAction ? (
        <PressableScale accessibilityRole="button" accessibilityLabel={action} onPress={onAction} hitSlop={10} style={{ minHeight: 28, justifyContent: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <AppText variant="caption" tone="accent" style={{ fontWeight: '600' }}>
              {action}
            </AppText>
            <Icon name="chevron-forward" size={14} color={colors.accentText} />
          </View>
        </PressableScale>
      ) : null}
    </View>
  );
}

function GoalTileView({
  icon,
  label,
  tile,
  value,
  target,
  color,
  onPress,
  wide,
  suffix,
}: {
  wide?: boolean;
  /** Extra context after the target line (e.g. the 7-day window). */
  suffix?: string;
  icon: IconName;
  label: string;
  tile: GoalTile;
  value: string;
  target: string | null;
  color: string;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  const a11y = target ? t('home.today.tileTargetA11y', { label, value, target }) : t('home.today.tileA11y', { label, value });
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityHint={t('home.today.open', { label })}
      onPress={onPress}
      scaleTo={0.96}
      style={({ pressed }) => ({
        width: wide ? '100%' : '48.5%',
        gap: spacing.sm,
        padding: spacing.md,
        borderRadius: radii.md,
        backgroundColor: pressed ? colors.surfaceHighlight : colors.surfaceElevated,
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <ProgressRing fraction={tile.fraction ?? 0} size={40} strokeWidth={4} color={color} trackColor={colors.surfaceHighlight} accessibilityLabel={a11y}>
          <Icon name={tile.reached ? 'checkmark' : icon} size={16} color={tile.fraction != null ? color : colors.textTertiary} />
        </ProgressRing>
        <AppText variant="caption" tone="secondary" numberOfLines={1} style={{ flex: 1 }}>
          {label}
        </AppText>
      </View>
      <View>
        <AppText variant="metricSmall" tabular numberOfLines={1} adjustsFontSizeToFit>
          {value}
        </AppText>
        <AppText variant="caption" tone="tertiary" numberOfLines={1} style={{ fontSize: 11, lineHeight: 14 }}>
          {[target ? t('home.today.ofTarget', { target }) : t('home.today.noTarget'), suffix].filter(Boolean).join(' · ')}
        </AppText>
      </View>
    </PressableScale>
  );
}

/** "Hoy": one ring per goal the user has (energy, water, workouts, habits), from real logs only. */
export function TodayCard() {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const lang = i18n.language;
  const todayKey = localDateKey(new Date());
  const wellbeingMode = useSettingsStore((s) => s.wellbeingMode);
  const targets = useNutritionGoalsStore((s) => s.targets);
  const waterGoal = useProfileStore((s) => s.preferences.waterGoalMl);
  const weeklyDays = useProfileStore((s) => s.preferences.weeklyDays);
  const weekDates = useWorkoutStore((s) => s.weekDates);
  const diary = useTodayDiary();
  const water = useWaterDay(todayKey);
  const habits = useHabitDay(todayKey);
  if (!diary.loaded && !water.loaded) return <SkeletonCard lines={3} />;
  const due = habits.items.filter((i) => !i.extra);
  const summary = todaySummary({
    kcal: wellbeingMode ? null : sumNutrients(diary.entries).kcal,
    kcalTarget: targets?.kcal ?? null,
    waterMl: water.totalMl,
    waterGoalMl: waterGoal,
    sessionsThisWeek: weekDates.length,
    weeklyDays,
    habitsDone: due.filter((i) => i.done).length,
    habitsDue: due.length,
  });
  const n = (v: number) => formatAmount(v, lang, 0);
  // With an odd number of tiles the last one spans the full row.
  const oddCount = [summary.energy, summary.water, summary.training, summary.habits].filter(Boolean).length % 2 === 1;
  const dateLabel = new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'short' }).format(new Date());
  return (
    <Card variant="accent" style={{ gap: spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <AppText variant="overline" tone="secondary" uppercase>
            {dateLabel}
          </AppText>
          <AppText variant="title" accessibilityRole="header">
            {t('home.today.title')}
          </AppText>
        </View>
        {summary.goalsWithTarget > 0 ? (
          <AppText variant="caption" tone="accent" style={{ fontWeight: '600', textAlign: 'right', flexShrink: 1 }} accessibilityLiveRegion="polite">
            {t('home.today.goalsReached', { done: summary.goalsReached, total: summary.goalsWithTarget })}
          </AppText>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.sm }}>
        {summary.energy ? (
          <GoalTileView
            icon="flame"
            label={t('home.today.energy')}
            tile={summary.energy}
            value={`${n(summary.energy.value)}`}
            target={summary.energy.target ? `${n(summary.energy.target)} ${t('nutrition.kcal')}` : null}
            color={colors.progress}
            onPress={() => router.push('/nutrition')}
          />
        ) : null}
        <GoalTileView
          icon="water"
          label={t('home.today.water')}
          tile={summary.water}
          value={formatLitres(summary.water.value, lang)}
          target={summary.water.target ? formatLitres(summary.water.target, lang) : null}
          color={colors.water}
          onPress={() => router.push({ pathname: '/hydration', params: { date: todayKey } })}
        />
        <GoalTileView
          icon="barbell"
          wide={oddCount && !summary.habits}
          label={t('home.today.training')}
          suffix={t('home.today.weekSuffix')}
          tile={summary.training}
          value={`${summary.training.value}`}
          target={summary.training.target ? `${summary.training.target}` : null}
          color={colors.textPrimary}
          onPress={() => router.push('/week-summary')}
        />
        {summary.habits ? (
          <GoalTileView
            icon="checkbox"
            wide={oddCount}
            label={t('home.today.habits')}
            tile={summary.habits}
            value={`${summary.habits.value}`}
            target={`${summary.habits.target}`}
            color={colors.fat}
            onPress={() => router.push('/habits')}
          />
        ) : null}
      </View>
      {summary.goalsWithTarget === 0 ? (
        <AppText variant="caption" tone="secondary">
          {t('home.today.noGoals')}
        </AppText>
      ) : null}
    </Card>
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

  // The in-progress workout is shown by the dock above the tab bar.
  if (active) return <></>;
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
  const headline = todayPending.length > 0 ? todayPending.map((r) => r.name).join(' · ') : t('home.todayWorkout');
  return (
    <Card variant="elevated" style={{ gap: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <IconBadge icon="barbell" tone="solid" size={44} />
        <View style={{ flex: 1 }}>
          {todayPending.length > 0 ? (
            <AppText variant="overline" tone="accent" uppercase>
              {t('home.todayWorkout')}
            </AppText>
          ) : null}
          <AppText variant="title" numberOfLines={2} accessibilityRole="header">
            {headline}
          </AppText>
        </View>
      </View>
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
        variant={todayPending.length > 0 ? 'outline' : 'primary'}
        onPress={() => void startWorkout()}
      />
      {shortcuts.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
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
        </View>
      ) : null}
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

  const header = <CardHeader icon="restaurant-outline" title={t('home.nutritionToday')} action={t('home.openDiary')} onAction={openDiary} />;
  if (today.error) {
    return (
      <Card style={{ gap: spacing.md }}>
        {header}
        <AppText variant="caption" tone="danger">
          {t('home.loadError')}
        </AppText>
      </Card>
    );
  }
  if (!today.loaded) return <SkeletonCard />;
  if (today.entries.length === 0) {
    return (
      <Card style={{ gap: spacing.md }}>
        {header}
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
    );
  }
  if (wellbeingMode) {
    return (
      <Card style={{ gap: spacing.md }}>
        {header}
        <AppText variant="body">{t('home.nutritionWellbeing', { count: today.entries.length })}</AppText>
      </Card>
    );
  }
  return <DayTotalsCard header={header} totals={sumNutrients(today.entries)} targets={targets} onSetGoals={() => router.push('/nutrition-calculator')} />;
}

/** Today's water: total, goal progress and quick-add buttons (real logs only). */
export function WaterTodayCard() {
  const { t } = useTranslation();
  const today = localDateKey(new Date());
  return <WaterCard date={today} showDetails={false} header={<CardHeader icon="water-outline" title={t('home.waterToday')} action={t('hydration.open')} onAction={() => router.push({ pathname: '/hydration', params: { date: today } })} />} />;
}

/** Today's habits as checkboxes; only real marks, nothing shown as missed. */
export function HabitsTodayCard() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const day = useHabitDay(localDateKey(new Date()));
  const header = <CardHeader icon="checkbox-outline" title={t('home.habitsToday')} action={day.hasHabits ? t('home.openHabits') : undefined} onAction={() => router.push('/habits')} />;
  if (day.error) {
    return (
      <Card style={{ gap: spacing.md }}>
        {header}
        <AppText variant="caption" tone="danger">
          {t('home.loadError')}
        </AppText>
      </Card>
    );
  }
  if (!day.loaded) return <SkeletonCard />;
  if (!day.hasHabits) {
    return (
      <Card style={{ gap: spacing.md }}>
        {header}
        <AppText variant="body" tone="secondary">
          {t('habits.none')}
        </AppText>
        <Button label={t('habits.new')} icon="add" variant="secondary" onPress={() => router.push('/habit-edit')} />
      </Card>
    );
  }
  return <HabitDayList day={day} header={header} />;
}

/** Last night as the user logged it (time in bed and how it felt), or a prompt to log it. */
export function SleepCard() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const today = localDateKey(new Date());
  const night = useSleepNights(today, 1);
  const log = night.logs[0] ?? null;
  const open = () => router.push({ pathname: '/sleep', params: { date: today } });
  const header = <CardHeader icon="moon-outline" title={t('home.sleepLastNight')} action={log ? t('home.sleepEdit') : undefined} onAction={open} />;
  if (night.error) {
    return (
      <Card style={{ gap: spacing.md }}>
        {header}
        <AppText variant="caption" tone="danger">
          {t('home.loadError')}
        </AppText>
      </Card>
    );
  }
  if (!night.loaded && !log) return <SkeletonCard lines={1} />;
  return (
    <Card style={{ gap: spacing.md }}>
      {header}
      {log ? (
        <View accessible style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <IconBadge icon="moon" tone="info" size={44} />
          <View style={{ flex: 1 }}>
            <AppText variant="metric" tabular>
              {formatSleepDuration(durationOf(log), t)}
            </AppText>
            <AppText variant="caption" tone="secondary">
              {log.quality ? t('home.sleepInBedQuality', { quality: t(`sleep.quality.${log.quality}`) }) : t('home.sleepInBed')}
            </AppText>
          </View>
        </View>
      ) : (
        <>
          <AppText variant="body" tone="secondary">
            {t('home.sleepEmpty')}
          </AppText>
          <Button label={t('home.sleepLog')} icon="moon-outline" variant="secondary" onPress={open} />
        </>
      )}
    </Card>
  );
}

function QuickAction({ icon, label, accessibilityLabel, onPress }: { icon: IconName; label: string; accessibilityLabel: string; onPress: () => void }) {
  const { colors, spacing, radii } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      scaleTo={0.95}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 84,
        backgroundColor: pressed ? colors.surfaceHighlight : colors.surfaceElevated,
        borderRadius: radii.md,
        paddingVertical: spacing.md,
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.sm,
      })}
    >
      <IconBadge icon={icon} tone="accent" size={36} />
      <AppText variant="caption" align="center" numberOfLines={1} style={{ fontWeight: '600' }}>
        {label}
      </AppText>
    </PressableScale>
  );
}

/** Real logging shortcuts for today: manual entry, Ciqual basic foods, barcode. */
export function QuickLogCard() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const params = () => ({ date: localDateKey(new Date()), meal: mealForTime(new Date()) });
  return (
    <Card style={{ gap: spacing.md }}>
      <CardHeader icon="flash-outline" title={t('home.quickLog')} />
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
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
    </Card>
  );
}

export function WeekCard() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const weekDates = useWorkoutStore((s) => s.weekDates);
  return (
    <Card style={{ gap: spacing.lg }}>
      <CardHeader icon="calendar-outline" title={t('home.weeklyConsistency')} action={t('weekSummary.open')} onAction={() => router.push('/week-summary')} />
      <WeekStrip dates={weekDates} />
      <AppText variant="caption" tone="secondary">
        {t('home.sessionsThisWeek', { count: weekDates.length })}
      </AppText>
    </Card>
  );
}

/** Summary of the latest completed workout (volume hidden in wellbeing mode). */
/** Power Level and the latest achievement (derived from local data). */
export function VictoryCard() {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const { victory, streak, loaded } = useVictory();
  if (!loaded) return <SkeletonCard lines={2} />;
  if (!victory) {
    return (
      <Card style={{ gap: spacing.md }}>
        <CardHeader icon="flash-outline" title={t('victory.homeTitle')} />
        <AppText variant="caption" tone="danger">
          {t('victory.loadError')}
        </AppText>
      </Card>
    );
  }
  const latest = recentAchievements(victory.achievements, 1)[0];
  return (
    <Card style={{ gap: spacing.md }}>
      <CardHeader icon="flash-outline" title={t('victory.homeTitle')} action={t('victory.open')} onAction={() => router.push('/victory')} />
      <PowerLevelBlock level={victory.level} />
      {streak ? <StreakBlock streak={streak} compact /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <IconBadge icon={latest ? 'trophy' : 'trophy-outline'} tone={latest ? 'accent' : 'neutral'} size={32} />
        <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
          {latest ? t('victory.latest', { name: achievementText(latest.id, i18n.language).title }) : t('victory.noneYet')}
        </AppText>
      </View>
    </Card>
  );
}

export function LastWorkoutCard() {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const last = useWorkoutStore((s) => s.history[0]);
  const unit = useSettingsStore((s) => s.weightUnit);
  const wellbeingMode = useSettingsStore((s) => s.wellbeingMode);
  if (!last) {
    return (
      <Card style={{ gap: spacing.md }}>
        <CardHeader icon="time-outline" title={t('home.lastWorkout')} />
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
    <Card style={{ gap: spacing.md }}>
      <CardHeader icon="time-outline" title={t('home.lastWorkout')} action={t('home.viewWorkout')} onAction={() => router.push({ pathname: '/workout/session', params: { id: last.id } })} />
      <View style={{ gap: 2 }}>
        <AppText variant="title" numberOfLines={1}>
          {last.name}
        </AppText>
        <AppText variant="caption" tone="secondary" style={{ textTransform: 'capitalize' }}>
          {date}
        </AppText>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {parts.map((part) => (
          <View key={part} style={{ paddingHorizontal: spacing.md, paddingVertical: spacing.xs + 2, borderRadius: 999, backgroundColor: colors.surfaceElevated }}>
            <AppText variant="caption" tabular style={{ fontWeight: '600' }}>
              {part}
            </AppText>
          </View>
        ))}
      </View>
    </Card>
  );
}
