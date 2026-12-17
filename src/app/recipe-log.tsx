import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Chip, StackScreen, TextField } from '@/components/ui';
import { formatAmount } from '@/features/nutrition/components/format';
import { dateFromKey, isDateKey, localDateKey } from '@/features/nutrition/domain/dates';
import { entryFromRecipe, LOG_SERVINGS_MAX, LOG_SERVINGS_MIN, parseLogServings, type Recipe } from '@/features/nutrition/domain/recipes';
import { MEAL_TYPES, type MealType } from '@/features/nutrition/domain/types';
import { useDiaryStore } from '@/features/nutrition/state/diaryStore';
import { getRecipeRepository } from '@/features/nutrition/state/recipesStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';

const QUICK_SERVINGS = [0.5, 1, 1.5, 2];

/** Logs servings of a recipe into the diary as one entry with the recipe's own maths. */
export default function RecipeLogScreen() {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const params = useLocalSearchParams<{ id?: string; date?: string; meal?: string; servings?: string }>();
  const date = params.date && isDateKey(params.date) ? params.date : localDateKey(new Date());
  const [meal, setMeal] = useState<MealType>(MEAL_TYPES.includes(params.meal as MealType) ? (params.meal as MealType) : 'lunch');
  const hideNumbers = useSettingsStore((s) => s.wellbeingMode);
  const save = useDiaryStore((s) => s.save);
  const [recipe, setRecipe] = useState<Recipe | null | undefined>(() => (params.id ? undefined : null));
  // Opened from the meal plan: start from the planned servings.
  const [servingsText, setServingsText] = useState(() => {
    const planned = params.servings ? parseLogServings(params.servings.replace('.', ',')) : null;
    return planned != null ? formatAmount(planned, i18n.language, 2) : '1';
  });
  const [showError, setShowError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!params.id) return;
    void getRecipeRepository()
      .then((repo) => repo.get(params.id as string))
      .then((r) => !cancelled && setRecipe(r))
      .catch(() => !cancelled && setRecipe(null));
    return () => {
      cancelled = true;
    };
  }, [params.id]);

  if (recipe === undefined) return <StackScreen>{null}</StackScreen>;
  if (recipe === null || recipe.ingredients.length === 0) {
    return (
      <StackScreen>
        <AppText variant="body" tone="secondary">
          {t('recipes.notFound')}
        </AppText>
      </StackScreen>
    );
  }

  const servings = parseLogServings(servingsText);
  const servingsLabel = (n: number) => t('recipes.servings', { count: n, formatted: formatAmount(n, i18n.language, 2) });
  const entryName = (n: number) => t('recipes.entryName', { name: recipe.name, servings: servingsLabel(n) });
  const entry = servings != null ? entryFromRecipe(recipe, servings, meal, entryName(servings)) : null;
  const mealLabel = (m: MealType) => t(`nutrition.meals.${m}`);
  const dayLabel = date === localDateKey(new Date()) ? t('nutrition.today') : new Intl.DateTimeFormat(i18n.language, { weekday: 'long', day: 'numeric', month: 'long' }).format(dateFromKey(date));
  const value = (v: number | null, unit: 'kcal' | 'g') =>
    v == null ? t('recipes.unknown') : unit === 'kcal' ? `${formatAmount(v, i18n.language, 0)} ${t('nutrition.kcal')}` : `${formatAmount(v, i18n.language)} g`;

  const onAdd = async () => {
    if (!entry) return setShowError(true);
    setBusy(true);
    const ok = await save(null, date, entry);
    setBusy(false);
    if (!ok) return notify(t('recipes.logFailed'), t('errors.database'));
    setAdded(t('recipes.added', { name: entry.name, meal: mealLabel(meal) }));
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
        <View style={{ gap: spacing.xs }}>
          <AppText variant="heading">{recipe.name}</AppText>
          <AppText variant="caption" tone="secondary">
            {t('recipes.makes', { servings: servingsLabel(recipe.servings) })}
          </AppText>
        </View>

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

        <View style={{ gap: spacing.sm }}>
          <AppText variant="caption" tone="secondary">
            {t('recipes.howMany')}
          </AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {QUICK_SERVINGS.map((n) => (
              <Chip
                key={n}
                label={formatAmount(n, i18n.language, 1)}
                accessibilityLabel={servingsLabel(n)}
                selected={servings === n}
                onPress={() => {
                  setServingsText(formatAmount(n, i18n.language, 1));
                  setShowError(false);
                }}
              />
            ))}
          </View>
          <TextField
            label={t('recipes.servingsToLog')}
            value={servingsText}
            onChangeText={(v) => {
              setServingsText(v);
              setShowError(false);
            }}
            keyboardType="decimal-pad"
            maxLength={5}
            accessibilityLabel={t('recipes.servingsToLog')}
            error={showError && servings == null ? t('recipes.error.logServings', { min: formatAmount(LOG_SERVINGS_MIN, i18n.language), max: LOG_SERVINGS_MAX }) : null}
          />
        </View>

        {entry && !hideNumbers ? (
          <Card style={{ gap: spacing.xs }} testID="recipe-log-preview">
            <AppText variant="bodyStrong">{entry.name}</AppText>
            <AppText variant="body" tone="secondary">
              {[value(entry.kcal, 'kcal'), `${t('recipes.protein')} ${value(entry.proteinG, 'g')}`, `${t('recipes.carbs')} ${value(entry.carbsG, 'g')}`, `${t('recipes.fat')} ${value(entry.fatG, 'g')}`].join(' · ')}
            </AppText>
          </Card>
        ) : null}

        {added ? (
          <AppText variant="bodyStrong" accessibilityLiveRegion="polite">
            {added}
          </AppText>
        ) : null}
        <Button
          label={t('recipes.logTo', { meal: mealLabel(meal) })}
          icon="add"
          size="lg"
          fullWidth
          loading={busy}
          onPress={() => void onAdd()}
        />
        {added ? <Button label={t('recipes.backToRecipes')} variant="ghost" onPress={() => router.back()} /> : null}
        <AppText variant="caption" tone="secondary">
          {t('recipes.logNote')}
        </AppText>
      </StackScreen>
    </KeyboardAvoidingView>
  );
}
