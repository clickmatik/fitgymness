import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Chip, Icon, SectionHeader, StackScreen, TextField } from '@/components/ui';
import { HABIT_SUGGESTIONS } from '@/content/habitSuggestions';
import { DEFAULT_HABIT_ICON, HABIT_ICONS, HABIT_NAME_MAX, validateHabit, type HabitError, type HabitIcon } from '@/features/habits/domain/habits';
import { useHabitStore } from '@/features/habits/state/habitStore';
import { clockFromMinutes, minutesFromClock } from '@/features/onboarding/domain/dailyRoutine';
import { useRemindersStore } from '@/features/reminders/state/remindersStore';
import { weekdayName } from '@/features/routines/components/weekdayLabels';
import { ALL_WEEKDAYS, hasWeekday, toggleWeekday } from '@/features/routines/domain/weekdays';
import { confirmAsync, notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

/** Create or edit a habit: name (or a suggestion), icon, planned days, pause. */
export default function HabitEditScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  const navigation = useNavigation();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = useHabitStore((s) => (id ? s.habits.find((h) => h.id === id) : undefined));
  const save = useHabitStore((s) => s.save);
  const remove = useHabitStore((s) => s.remove);

  const [name, setName] = useState(existing?.name ?? '');
  const [icon, setIcon] = useState<HabitIcon>(existing?.icon ?? DEFAULT_HABIT_ICON);
  const [weekdays, setWeekdays] = useState(existing?.weekdays ?? ALL_WEEKDAYS);
  const [paused, setPaused] = useState(existing?.paused ?? false);
  const [error, setError] = useState<HabitError | null>(null);
  const storedReminder = useRemindersStore((s) => (id ? s.habitTimes[id] : undefined));
  const setHabitTime = useRemindersStore((s) => s.setHabitTime);
  const [remind, setRemind] = useState(storedReminder != null);
  const [remindText, setRemindText] = useState(clockFromMinutes(storedReminder ?? 20 * 60));
  const [remindError, setRemindError] = useState<'empty' | 'invalid' | null>(null);
  const [busy, setBusy] = useState(false);
  const lang = i18n.language.startsWith('en') ? 'en' : 'es';

  useEffect(() => {
    navigation.setOptions({ title: id ? t('habits.editTitle') : t('habits.newTitle') });
  }, [navigation, id, t]);

  if (id && !existing) {
    return (
      <StackScreen>
        <AppText variant="body" tone="secondary">
          {t('habits.notFound')}
        </AppText>
      </StackScreen>
    );
  }

  const onSave = async () => {
    const draft = { name, icon, weekdays, paused };
    const v = validateHabit(draft);
    if (!v.ok) return setError(v.error);
    const remindAt = remind ? minutesFromClock(remindText) : null;
    if (remind && (remindAt == null || remindAt === 'invalid')) return setRemindError(remindAt == null ? 'empty' : 'invalid');
    setBusy(true);
    const res = await save(id ?? null, draft);
    setBusy(false);
    if (res.ok) {
      void setHabitTime(res.id, remindAt as number | null);
      return router.back();
    }
    if (res.reason === 'limit') notify(t('habits.saveFailedTitle'), t('habits.limit', { max: 30 }));
    else notify(t('habits.saveFailedTitle'), t('errors.database'));
  };

  const onDelete = async () => {
    if (!existing) return;
    const ok = await confirmAsync({
      title: t('habits.deleteTitle'),
      message: t('habits.deleteBody', { name: existing.name }),
      confirmLabel: t('habits.delete'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    if (await remove(existing.id)) router.back();
    else notify(t('habits.saveFailedTitle'), t('errors.database'));
  };

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
      <TextField
        label={t('habits.nameLabel')}
        value={name}
        onChangeText={(v) => {
          setName(v);
          setError(null);
        }}
        maxLength={HABIT_NAME_MAX + 10}
        error={error === 'nameEmpty' || error === 'nameTooLong' ? t(`habits.error.${error}`, { max: HABIT_NAME_MAX }) : null}
        accessibilityLabel={t('habits.nameLabel')}
        autoFocus={!id}
      />
      {!id ? (
        <View style={{ gap: spacing.sm }}>
          <AppText variant="caption" tone="secondary">
            {t('habits.suggestions')}
          </AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {HABIT_SUGGESTIONS.map((s) => (
              <Chip
                key={s.id}
                label={s.name[lang]}
                accessibilityLabel={t('habits.useSuggestion', { name: s.name[lang] })}
                selected={name === s.name[lang]}
                onPress={() => {
                  setName(s.name[lang]);
                  setIcon(s.icon);
                  setError(null);
                }}
              />
            ))}
          </View>
        </View>
      ) : null}

      <SectionHeader title={t('habits.iconTitle')} />
      <Card style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {HABIT_ICONS.map((name) => {
          const selected = icon === name;
          return (
            <Pressable
              key={name}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              aria-checked={selected}
              accessibilityLabel={t(`habits.icons.${name}`)}
              onPress={() => setIcon(name)}
              style={{
                width: touchTarget + 4,
                height: touchTarget + 4,
                borderRadius: radii.md,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: selected ? colors.accentMuted : 'transparent',
                borderWidth: selected ? 2 : 0,
                borderColor: colors.accent,
              }}
            >
              <Icon name={name} size={24} color={selected ? colors.accentText : colors.textSecondary} />
            </Pressable>
          );
        })}
      </Card>

      <SectionHeader title={t('habits.daysTitle')} />
      <View style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {Array.from({ length: 7 }, (_, i) => (
            <Chip
              key={i}
              label={weekdayName(i, i18n.language, 'short')}
              accessibilityLabel={weekdayName(i, i18n.language, 'long')}
              selected={hasWeekday(weekdays, i)}
              onPress={() => {
                setWeekdays(toggleWeekday(weekdays, i));
                setError(null);
              }}
            />
          ))}
        </View>
        <Chip
          label={t('habits.everyDay')}
          selected={weekdays === ALL_WEEKDAYS}
          onPress={() => {
            setWeekdays(ALL_WEEKDAYS);
            setError(null);
          }}
        />
        {error === 'noDays' ? (
          <AppText variant="caption" tone="danger">
            {t('habits.error.noDays')}
          </AppText>
        ) : null}
      </View>

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <AppText variant="bodyStrong">{t('habits.pause')}</AppText>
          <AppText variant="caption" tone="secondary">
            {t('habits.pauseHint')}
          </AppText>
        </View>
        <Switch
          accessibilityLabel={t('habits.pause')}
          value={paused}
          onValueChange={setPaused}
          trackColor={{ true: colors.accent, false: colors.surfaceHighlight }}
        />
      </Card>

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <AppText variant="bodyStrong">{t('reminders.habitToggle')}</AppText>
          <AppText variant="caption" tone="secondary">
            {t('reminders.habitToggleHint')}
          </AppText>
        </View>
        <Switch
          accessibilityLabel={t('reminders.habitToggle')}
          value={remind}
          onValueChange={(v) => {
            setRemind(v);
            setRemindError(null);
          }}
          trackColor={{ true: colors.accent, false: colors.surfaceHighlight }}
        />
      </Card>
      {remind ? (
        <TextField
          label={t('reminders.habitTime')}
          value={remindText}
          onChangeText={(v) => {
            setRemindText(v);
            setRemindError(null);
          }}
          placeholder="20:00"
          keyboardType="numbers-and-punctuation"
          maxLength={5}
          accessibilityLabel={t('reminders.habitTime')}
          error={remindError ? t(`reminders.error.habit_${remindError}`) : null}
        />
      ) : null}

      <Button label={t('habits.save')} onPress={() => void onSave()} loading={busy} fullWidth size="lg" />
      {existing ? <Button label={t('habits.delete')} icon="trash-outline" variant="danger" onPress={() => void onDelete()} /> : null}
    </StackScreen>
  );
}
