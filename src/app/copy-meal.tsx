import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Chip, Icon, StackScreen } from '@/components/ui';
import { DaySwitcher } from '@/features/nutrition/components/DaySwitcher';
import { formatAmount } from '@/features/nutrition/components/format';
import { entriesToCopy } from '@/features/nutrition/domain/copyMeal';
import { addDays, isDateKey, localDateKey } from '@/features/nutrition/domain/dates';
import { MEAL_TYPES, type DiaryEntry, type MealType } from '@/features/nutrition/domain/types';
import { useDiaryStore } from '@/features/nutrition/state/diaryStore';
import { useDiaryDay } from '@/features/nutrition/state/useDiaryDay';
import { notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

/** Copy foods from a meal of another day into a meal of the day shown in the diary. */
export default function CopyMealScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const params = useLocalSearchParams<{ date?: string; meal?: string }>();
  const target = params.date && isDateKey(params.date) ? params.date : localDateKey(new Date());
  const meal: MealType = MEAL_TYPES.includes(params.meal as MealType) ? (params.meal as MealType) : 'breakfast';
  const [sourceDate, setSourceDate] = useState(() => addDays(target, -1));
  const [sourceMeal, setSourceMeal] = useState<MealType>(meal);
  const day = useDiaryDay(sourceDate);
  const entries = day.entries.filter((e) => e.meal === sourceMeal);

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
      <AppText variant="body" tone="secondary">
        {t('copyMeal.intro', { meal: t(`nutrition.meals.${meal}`) })}
      </AppText>
      <DaySwitcher date={sourceDate} onShift={(d) => setSourceDate(addDays(sourceDate, d))} onToday={() => setSourceDate(localDateKey(new Date()))} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {MEAL_TYPES.map((m) => (
          <Chip key={m} label={t(`nutrition.meals.${m}`)} accessibilityLabel={t('copyMeal.fromMealA11y', { meal: t(`nutrition.meals.${m}`) })} selected={sourceMeal === m} onPress={() => setSourceMeal(m)} />
        ))}
      </View>
      {day.error ? (
        <AppText variant="caption" tone="danger">
          {t('errors.database')}
        </AppText>
      ) : null}
      {day.loaded ? <SourcePicker key={`${sourceDate}:${sourceMeal}`} entries={entries} target={target} meal={meal} sameMeal={sourceDate === target && sourceMeal === meal} /> : null}
    </StackScreen>
  );
}

/** Foods of the chosen source meal, all ticked; remounted (via key) when the source changes. */
function SourcePicker({ entries, target, meal, sameMeal }: { entries: DiaryEntry[]; target: string; meal: MealType; sameMeal: boolean }) {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const addMany = useDiaryStore((s) => s.addMany);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(entries.map((e) => e.id)));
  const [busy, setBusy] = useState(false);

  if (entries.length === 0) {
    return (
      <Card>
        <AppText variant="body" tone="secondary">
          {t('copyMeal.empty')}
        </AppText>
      </Card>
    );
  }

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };

  const onCopy = async () => {
    const rows = entriesToCopy(entries, selected, meal);
    if (rows.length === 0) return;
    setBusy(true);
    const ok = await addMany(target, rows);
    setBusy(false);
    if (ok) router.back();
    else notify(t('copyMeal.failedTitle'), t('errors.database'));
  };

  return (
    <>
      <Card style={{ paddingVertical: 0 }}>
        {entries.map((e, i) => {
          const checked = selected.has(e.id);
          return (
            <Pressable
              key={e.id}
              accessibilityRole="checkbox"
              accessibilityState={{ checked }}
              aria-checked={checked}
              accessibilityLabel={e.name}
              onPress={() => toggle(e.id)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget + 8, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border }}
            >
              <Icon name={checked ? 'checkbox' : 'square-outline'} size={24} color={checked ? colors.accentText : colors.textSecondary} />
              <AppText variant="body" style={{ flex: 1 }}>
                {e.name}
              </AppText>
              {e.amountG != null ? (
                <AppText variant="caption" tone="secondary" tabular>
                  {`${formatAmount(e.amountG, i18n.language)} g`}
                </AppText>
              ) : null}
            </Pressable>
          );
        })}
      </Card>
      {sameMeal ? (
        <AppText variant="caption" tone="secondary">
          {t('copyMeal.sameMeal')}
        </AppText>
      ) : null}
      <Button
        label={t('copyMeal.copy', { count: selected.size, meal: t(`nutrition.meals.${meal}`) })}
        icon="copy-outline"
        onPress={() => void onCopy()}
        loading={busy}
        disabled={selected.size === 0}
        fullWidth
        size="lg"
      />
    </>
  );
}
