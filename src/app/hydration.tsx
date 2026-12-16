import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Chip, IconButton, SectionHeader, StackScreen, TextField } from '@/components/ui';
import { formatLitres, formatMl } from '@/features/hydration/components/format';
import { WaterCard } from '@/features/hydration/components/WaterCard';
import { GOAL_PRESETS_ML, validateGoal, validateLogAmount, type AmountError } from '@/features/hydration/domain/hydration';
import { useHydrationStore } from '@/features/hydration/state/hydrationStore';
import { useWaterDay, useWaterHistory } from '@/features/hydration/state/useWater';
import { DaySwitcher } from '@/features/nutrition/components/DaySwitcher';
import { addDays, dateFromKey, isDateKey, localDateKey } from '@/features/nutrition/domain/dates';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';

/** Water log for a day: quick add, custom amount, drinks list, optional goal, last 7 days. */
export default function HydrationScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  const lang = i18n.language;
  const params = useLocalSearchParams<{ date?: string }>();
  const [date, setDate] = useState(() => (params.date && isDateKey(params.date) ? params.date : localDateKey(new Date())));
  const day = useWaterDay(date);
  const history = useWaterHistory(date, 7);
  const add = useHydrationStore((s) => s.add);
  const remove = useHydrationStore((s) => s.remove);
  const goal = useProfileStore((s) => s.preferences.waterGoalMl);
  const updatePreferences = useProfileStore((s) => s.updatePreferences);

  const [amount, setAmount] = useState('');
  const [amountError, setAmountError] = useState<AmountError | null>(null);
  const [goalText, setGoalText] = useState('');
  const [goalError, setGoalError] = useState<AmountError | null>(null);

  const amountMessage = (e: AmountError | null) =>
    e ? t(`hydration.amountError.${e}`, { min: 10, max: 3000 }) : null;
  const goalMessage = (e: AmountError | null) =>
    e ? t(`hydration.goalError.${e}`, { min: formatLitres(500, lang), max: formatLitres(6000, lang) }) : null;

  const onAddCustom = async () => {
    const v = validateLogAmount(amount);
    if (!v.ok) return setAmountError(v.error);
    setAmountError(null);
    const id = await add(date, v.ml);
    if (id) setAmount('');
    else notify(t('hydration.saveFailedTitle'), t('errors.database'));
  };
  const onRemove = async (id: string) => {
    if (!(await remove(id))) notify(t('hydration.saveFailedTitle'), t('errors.database'));
  };
  const setGoal = (ml: number | null) => {
    updatePreferences({ waterGoalMl: ml });
    setGoalText('');
    setGoalError(null);
  };
  const onSaveCustomGoal = () => {
    const v = validateGoal(goalText);
    if (!v.ok) return setGoalError(v.error);
    setGoal(v.ml);
  };
  const time = (iso: string) => new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  const maxDay = Math.max(1, goal ?? 0, ...history.series.map((d) => d.totalMl));
  const weekday = (key: string) => new Intl.DateTimeFormat(lang, { weekday: 'narrow' }).format(dateFromKey(key));
  const weekdayLong = (key: string) => new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long' }).format(dateFromKey(key));

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
      <DaySwitcher date={date} onShift={(d) => setDate(addDays(date, d))} onToday={() => setDate(localDateKey(new Date()))} />
      <WaterCard date={date} showDetails={false} />

      {/* Text fields stay outside cards: same surface colour would hide them. */}
      <View style={{ gap: spacing.md }}>
        <TextField
          label={t('hydration.customLabel')}
          hint={t('hydration.customHint')}
          value={amount}
          onChangeText={(v) => {
            setAmount(v);
            setAmountError(null);
          }}
          keyboardType="number-pad"
          inputMode="numeric"
          maxLength={5}
          error={amountMessage(amountError)}
          accessibilityLabel={t('hydration.customLabel')}
          onSubmitEditing={() => void onAddCustom()}
        />
        <Button label={t('hydration.addCustom')} icon="add" variant="secondary" onPress={() => void onAddCustom()} />
      </View>

      <SectionHeader title={t('hydration.drinks')} />
      {day.loaded && day.logs.length === 0 ? (
        <AppText variant="body" tone="secondary">
          {t('hydration.empty')}
        </AppText>
      ) : (
        <Card style={{ paddingVertical: 0 }}>
          {day.logs.map((log, i) => (
            <View
              key={log.id}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                minHeight: 56,
                borderBottomWidth: i === day.logs.length - 1 ? 0 : 1,
                borderBottomColor: colors.border,
              }}
            >
              <AppText variant="bodyStrong" tabular style={{ flex: 1 }}>
                {formatMl(log.amountMl, lang)}
              </AppText>
              <AppText variant="caption" tone="secondary" tabular>
                {time(log.createdAt)}
              </AppText>
              <IconButton
                icon="trash-outline"
                accessibilityLabel={t('hydration.removeA11y', { amount: formatMl(log.amountMl, lang), time: time(log.createdAt) })}
                onPress={() => void onRemove(log.id)}
              />
            </View>
          ))}
        </Card>
      )}

      <SectionHeader title={t('hydration.goalTitle')} />
      <Card style={{ gap: spacing.md }}>
        <AppText variant="body">{goal ? t('hydration.goalCurrent', { goal: formatLitres(goal, lang) }) : t('hydration.goalNone')}</AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {GOAL_PRESETS_ML.map((ml) => (
            <Chip
              key={ml}
              label={formatLitres(ml, lang)}
              accessibilityLabel={t('hydration.goalPresetA11y', { goal: formatLitres(ml, lang) })}
              selected={goal === ml}
              onPress={() => setGoal(ml)}
            />
          ))}
          <Chip label={t('hydration.goalOff')} selected={goal == null} onPress={() => setGoal(null)} />
        </View>
        <AppText variant="caption" tone="secondary">
          {t('hydration.reference')}
        </AppText>
      </Card>
      <View style={{ gap: spacing.md }}>
        <TextField
          label={t('hydration.goalCustomLabel')}
          value={goalText}
          onChangeText={(v) => {
            setGoalText(v);
            setGoalError(null);
          }}
          keyboardType="number-pad"
          inputMode="numeric"
          maxLength={5}
          error={goalMessage(goalError)}
          accessibilityLabel={t('hydration.goalCustomLabel')}
          onSubmitEditing={onSaveCustomGoal}
        />
        <Button label={t('hydration.goalSave')} variant="secondary" onPress={onSaveCustomGoal} />
      </View>

      <SectionHeader title={t('hydration.lastDays')} />
      <Card style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, height: 96 }}>
          {history.series.map((d) => (
            <View
              key={d.date}
              accessible
              accessibilityLabel={t('hydration.dayA11y', { day: weekdayLong(d.date), amount: formatLitres(d.totalMl, lang) })}
              style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%', gap: spacing.xs }}
            >
              <View
                style={{
                  width: '70%',
                  height: `${Math.max(d.totalMl > 0 ? 4 : 2, (d.totalMl / maxDay) * 76)}%`,
                  borderRadius: radii.sm,
                  backgroundColor: d.totalMl > 0 ? (d.date === date ? colors.accent : colors.accentText) : colors.surfaceElevated,
                }}
              />
              <AppText variant="caption" tone={d.date === date ? 'primary' : 'secondary'}>
                {weekday(d.date)}
              </AppText>
            </View>
          ))}
        </View>
        <AppText variant="caption" tone="secondary">
          {t('hydration.lastDaysNote')}
        </AppText>
      </Card>
      <Button label={t('reminders.title')} icon="notifications-outline" variant="ghost" onPress={() => router.push('/reminders')} />
    </StackScreen>
  );
}
