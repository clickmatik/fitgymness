import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Chip, IconButton, StackScreen } from '@/components/ui';
import { formatAmount } from '@/features/nutrition/components/format';
import { dateFromKey, isDateKey, localDateKey } from '@/features/nutrition/domain/dates';
import { sumNutrients } from '@/features/nutrition/domain/nutrients';
import { MEAL_TYPES, type MealType } from '@/features/nutrition/domain/types';
import { useSavedMealsStore } from '@/features/nutrition/state/savedMealsStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { confirmAsync, notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';

/** Saved meals: log one into the diary in one go, or delete it. */
export default function SavedMealsScreen() {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const params = useLocalSearchParams<{ date?: string; meal?: string }>();
  const date = params.date && isDateKey(params.date) ? params.date : localDateKey(new Date());
  const [meal, setMeal] = useState<MealType>(MEAL_TYPES.includes(params.meal as MealType) ? (params.meal as MealType) : 'breakfast');
  const meals = useSavedMealsStore((s) => s.meals);
  const loaded = useSavedMealsStore((s) => s.loaded);
  const error = useSavedMealsStore((s) => s.error);
  const refresh = useSavedMealsStore((s) => s.refresh);
  const log = useSavedMealsStore((s) => s.log);
  const remove = useSavedMealsStore((s) => s.remove);
  const wellbeingMode = useSettingsStore((s) => s.wellbeingMode);
  const [added, setAdded] = useState<{ name: string; count: number; meal: MealType } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const mealLabel = (m: MealType) => t(`nutrition.meals.${m}`);
  const dayLabel = date === localDateKey(new Date()) ? t('nutrition.today') : new Intl.DateTimeFormat(i18n.language, { weekday: 'long', day: 'numeric', month: 'long' }).format(dateFromKey(date));

  const onLog = async (id: string, name: string) => {
    setBusy(id);
    const count = await log(id, date, meal);
    setBusy(null);
    if (count == null) notify(t('savedMeals.logFailedTitle'), t('errors.database'));
    else setAdded({ name, count, meal });
  };

  const onDelete = async (id: string, name: string) => {
    const ok = await confirmAsync({
      title: t('savedMeals.deleteTitle'),
      message: t('savedMeals.deleteBody', { name }),
      confirmLabel: t('savedMeals.delete'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    if (!(await remove(id))) notify(t('savedMeals.logFailedTitle'), t('errors.database'));
  };

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
      <View style={{ gap: spacing.sm }}>
        <AppText variant="caption" tone="secondary">
          {t('savedMeals.addTo', { day: dayLabel })}
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {MEAL_TYPES.map((m) => (
            <Chip key={m} label={mealLabel(m)} selected={meal === m} onPress={() => setMeal(m)} />
          ))}
        </View>
      </View>

      {added ? (
        <AppText variant="bodyStrong" accessibilityLiveRegion="polite">
          {t('savedMeals.added', { count: added.count, name: added.name, meal: mealLabel(added.meal) })}
        </AppText>
      ) : null}
      {error ? (
        <AppText variant="caption" tone="danger">
          {t('errors.database')}
        </AppText>
      ) : null}

      {loaded && meals.length === 0 ? (
        <Card style={{ gap: spacing.sm }}>
          <AppText variant="bodyStrong">{t('savedMeals.emptyTitle')}</AppText>
          <AppText variant="body" tone="secondary">
            {t('savedMeals.emptyBody')}
          </AppText>
        </Card>
      ) : null}

      {meals.map((m) => {
        const totals = sumNutrients(m.items);
        const kcal = !wellbeingMode && totals.missing.kcal < m.items.length ? `${formatAmount(totals.kcal, i18n.language, 0)} ${t('nutrition.kcal')}` : null;
        const summary = [t('savedMeals.foods', { count: m.items.length }), kcal].filter(Boolean).join(' · ');
        return (
          <Card key={m.id} style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <AppText variant="heading">{m.name}</AppText>
                <AppText variant="caption" tone="secondary">
                  {summary}
                </AppText>
              </View>
              <IconButton icon="trash-outline" accessibilityLabel={t('savedMeals.deleteA11y', { name: m.name })} onPress={() => void onDelete(m.id, m.name)} />
            </View>
            <AppText variant="body" tone="secondary">
              {m.items.map((i) => i.name).join(', ')}
            </AppText>
            <Button
              label={t('savedMeals.logTo', { meal: mealLabel(meal) })}
              accessibilityLabel={t('savedMeals.logA11y', { name: m.name, meal: mealLabel(meal) })}
              icon="add"
              variant="secondary"
              loading={busy === m.id}
              onPress={() => void onLog(m.id, m.name)}
            />
          </Card>
        );
      })}

      {added ? <Button label={t('savedMeals.backToDiary')} variant="ghost" onPress={() => router.back()} /> : null}
      <AppText variant="caption" tone="secondary">
        {t('savedMeals.note')}
      </AppText>
    </StackScreen>
  );
}
