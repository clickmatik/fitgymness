import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, StackScreen, TextField } from '@/components/ui';
import { formatAmount } from '@/features/nutrition/components/format';
import { SAVED_MEAL_ITEMS_MAX, SAVED_MEAL_NAME_MAX, suggestedName, validateSavedMeal, type SavedMealError } from '@/features/nutrition/domain/savedMeals';
import { MEAL_TYPES, type MealType } from '@/features/nutrition/domain/types';
import { useDiaryStore } from '@/features/nutrition/state/diaryStore';
import { useSavedMealsStore } from '@/features/nutrition/state/savedMealsStore';
import { notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';

/** Save the foods of one diary meal (the day shown in the diary) as a saved meal. */
export default function SavedMealNewScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const params = useLocalSearchParams<{ meal?: string }>();
  const meal: MealType = MEAL_TYPES.includes(params.meal as MealType) ? (params.meal as MealType) : 'breakfast';
  const allEntries = useDiaryStore((s) => s.entries);
  const entries = allEntries.filter((e) => e.meal === meal);
  const existing = useSavedMealsStore((s) => s.meals);
  const refresh = useSavedMealsStore((s) => s.refresh);
  const create = useSavedMealsStore((s) => s.create);
  const [name, setName] = useState(() => suggestedName(t(`nutrition.meals.${meal}`), existing.map((m) => m.name)));
  const [error, setError] = useState<SavedMealError | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const onSave = async () => {
    const v = validateSavedMeal(name, entries.length);
    if (!v.ok) return setError(v.error);
    setBusy(true);
    const res = await create(v.name, entries);
    setBusy(false);
    if (res.ok) {
      notify(t('savedMeals.savedTitle'), t('savedMeals.savedBody', { name: v.name }));
      return router.back();
    }
    notify(t('savedMeals.saveFailedTitle'), res.reason === 'limit' ? t('savedMeals.limit', { max: 50 }) : t('errors.database'));
  };

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
      <AppText variant="body" tone="secondary">
        {t('savedMeals.newIntro')}
      </AppText>
      <TextField
        label={t('savedMeals.nameLabel')}
        value={name}
        onChangeText={(v) => {
          setName(v);
          setError(null);
        }}
        maxLength={SAVED_MEAL_NAME_MAX + 10}
        accessibilityLabel={t('savedMeals.nameLabel')}
        error={error === 'nameEmpty' || error === 'nameTooLong' ? t(`savedMeals.error.${error}`, { max: SAVED_MEAL_NAME_MAX }) : null}
      />
      <Card style={{ paddingVertical: 0 }}>
        {entries.map((e, i) => (
          <View key={e.id} style={{ flexDirection: 'row', gap: spacing.sm, paddingVertical: spacing.md, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border }}>
            <AppText variant="body" style={{ flex: 1 }}>
              {e.name}
            </AppText>
            {e.amountG != null ? (
              <AppText variant="caption" tone="secondary" tabular>
                {`${formatAmount(e.amountG, i18n.language)} g`}
              </AppText>
            ) : null}
          </View>
        ))}
        {entries.length === 0 ? (
          <AppText variant="body" tone="secondary" style={{ paddingVertical: spacing.md }}>
            {t('savedMeals.nothingToSave')}
          </AppText>
        ) : null}
      </Card>
      {error === 'noItems' || error === 'tooManyItems' ? (
        <AppText variant="caption" tone="danger">
          {t(`savedMeals.error.${error}`, { max: SAVED_MEAL_ITEMS_MAX })}
        </AppText>
      ) : null}
      <Button label={t('savedMeals.save')} onPress={() => void onSave()} loading={busy} disabled={entries.length === 0} fullWidth size="lg" />
    </StackScreen>
  );
}
