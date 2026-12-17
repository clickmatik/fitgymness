import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Icon, SectionHeader, StackScreen, TextField } from '@/components/ui';
import { formatAmount } from '@/features/nutrition/components/format';
import {
  NUTRIENT_KEYS,
  RECIPE_INGREDIENTS_MAX,
  RECIPE_NAME_MAX,
  RECIPES_MAX,
  recipeTotals,
  SERVINGS_MAX,
  validateRecipe,
  type NutrientKey,
  type RecipeError,
} from '@/features/nutrition/domain/recipes';
import type { Nutrients } from '@/features/nutrition/domain/types';
import { getRecipeRepository, useRecipesStore } from '@/features/nutrition/state/recipesStore';
import { useRecipeDraftStore } from '@/features/nutrition/state/recipeDraftStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { confirmAsync, notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

const LABEL_KEY: Record<NutrientKey, string> = { kcal: 'recipes.kcalShort', proteinG: 'recipes.protein', carbsG: 'recipes.carbs', fatG: 'recipes.fat' };

/** Create or edit a recipe: name, servings, ingredients by weight, and what one serving adds up to. */
export default function RecipeEditScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const navigation = useNavigation();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const hideNumbers = useSettingsStore((s) => s.wellbeingMode);
  const save = useRecipesStore((s) => s.save);
  const remove = useRecipesStore((s) => s.remove);
  const draft = useRecipeDraftStore();
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>(id ? 'loading' : 'ready');
  // After the first save attempt, errors follow the form live (fixed ones disappear).
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    navigation.setOptions({ title: id ? t('recipes.editTitle') : t('recipes.newTitle') });
  }, [navigation, id, t]);

  // Each visit starts a fresh draft: the saved recipe, or an empty one.
  useEffect(() => {
    let cancelled = false;
    if (!id) {
      useRecipeDraftStore.getState().begin(null);
      return;
    }
    void getRecipeRepository()
      .then((repo) => repo.get(id))
      .then((recipe) => {
        if (cancelled) return;
        if (!recipe) return setState('missing');
        useRecipeDraftStore.getState().begin(recipe);
        setState('ready');
      })
      .catch(() => !cancelled && setState('missing'));
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (state === 'missing') {
    return (
      <StackScreen>
        <AppText variant="body" tone="secondary">
          {t('recipes.notFound')}
        </AppText>
      </StackScreen>
    );
  }
  if (state === 'loading') return <StackScreen>{null}</StackScreen>;

  const servingsNumber = Number(draft.servingsText.replace(',', '.'));
  const servings = Number.isInteger(servingsNumber) && servingsNumber >= 1 && servingsNumber <= SERVINGS_MAX ? servingsNumber : 1;
  const totals = recipeTotals(draft.ingredients, servings);
  const check = validateRecipe(draft.name, draft.servingsText, draft.ingredients.length);
  const errors: RecipeError[] = tried && !check.ok ? check.errors : [];
  const has = (e: RecipeError) => errors.includes(e);
  const nameError = has('nameEmpty') ? t('recipes.error.nameEmpty') : has('nameTooLong') ? t('recipes.error.nameTooLong', { max: RECIPE_NAME_MAX }) : null;
  const listError = has('noIngredients') ? t('recipes.error.noIngredients') : has('tooManyIngredients') ? t('recipes.error.tooManyIngredients', { max: RECIPE_INGREDIENTS_MAX }) : null;

  const valueText = (n: Nutrients, k: NutrientKey) => {
    const v = n[k];
    if (v == null) return t('recipes.unknown');
    return k === 'kcal' ? `${formatAmount(v, i18n.language, 0)} ${t('nutrition.kcal')}` : `${formatAmount(v, i18n.language)} g`;
  };

  const onSave = async () => {
    const v = validateRecipe(draft.name, draft.servingsText, draft.ingredients.length);
    setTried(true);
    if (!v.ok) return;
    setBusy(true);
    const res = await save({ id: draft.id, name: v.name, servings: v.servings, ingredients: draft.ingredients });
    setBusy(false);
    if (res.ok) return router.back();
    notify(t('recipes.saveFailed'), res.reason === 'limit' ? t('recipes.limit', { max: RECIPES_MAX }) : t('errors.database'));
  };

  const onDelete = async () => {
    if (!draft.id) return;
    const ok = await confirmAsync({
      title: t('recipes.deleteTitle'),
      message: t('recipes.deleteBody', { name: draft.name }),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    if (await remove(draft.id)) router.back();
    else notify(t('recipes.saveFailed'), t('errors.database'));
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
        <TextField
          label={t('recipes.name')}
          placeholder={t('recipes.namePlaceholder')}
          value={draft.name}
          onChangeText={draft.setName}
          maxLength={RECIPE_NAME_MAX + 10}
          accessibilityLabel={t('recipes.name')}
          error={nameError}
          autoFocus={!id}
        />
        <TextField
          label={t('recipes.servingsLabel')}
          hint={t('recipes.servingsHint', { max: SERVINGS_MAX })}
          value={draft.servingsText}
          onChangeText={draft.setServingsText}
          keyboardType="number-pad"
          maxLength={3}
          accessibilityLabel={t('recipes.servingsLabel')}
          error={has('servingsInvalid') ? t('recipes.error.servingsInvalid', { max: SERVINGS_MAX }) : null}
        />

        <SectionHeader title={t('recipes.ingredientsTitle', { count: draft.ingredients.length })} />
        <View style={{ gap: spacing.sm }}>
          {draft.ingredients.length > 0 ? (
            <Card style={{ paddingVertical: 0 }} testID="recipe-ingredients">
              {draft.ingredients.map((ing, index) => {
                const kcal = recipeTotals([ing], 1).total.kcal;
                const detail = [`${formatAmount(ing.amountG, i18n.language)} g`, !hideNumbers && kcal != null ? `${formatAmount(kcal, i18n.language, 0)} ${t('nutrition.kcal')}` : null]
                  .filter(Boolean)
                  .join(' · ');
                return (
                  <Pressable
                    key={ing.id}
                    accessibilityRole="button"
                    accessibilityLabel={t('recipes.ingredientA11y', { name: ing.name, detail })}
                    accessibilityHint={t('recipes.ingredientHint')}
                    onPress={() => router.push({ pathname: '/recipe-ingredient', params: { index: String(index) } })}
                    style={({ pressed }) => ({
                      minHeight: touchTarget + 12,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.sm,
                      paddingVertical: spacing.sm,
                      borderTopWidth: index === 0 ? 0 : 1,
                      borderTopColor: colors.border,
                      opacity: pressed ? 0.7 : 1,
                    })}
                  >
                    <View style={{ flex: 1 }}>
                      <AppText variant="bodyStrong">{ing.name}</AppText>
                      <AppText variant="caption" tone="secondary">
                        {detail}
                      </AppText>
                    </View>
                    <Icon name="chevron-forward" size={18} color={colors.textSecondary} />
                  </Pressable>
                );
              })}
            </Card>
          ) : null}
          {listError ? (
            <AppText variant="caption" tone="danger">
              {listError}
            </AppText>
          ) : null}
          <Button
            label={t('recipes.addIngredient')}
            icon="add"
            variant="secondary"
            disabled={draft.ingredients.length >= RECIPE_INGREDIENTS_MAX}
            onPress={() => router.push('/recipe-ingredient')}
          />
        </View>

        {draft.ingredients.length > 0 ? (
          <Card style={{ gap: spacing.sm }} testID="recipe-totals">
            <AppText variant="bodyStrong">{t('recipes.perServingTitle', { count: servings })}</AppText>
            <AppText variant="body" tone="secondary">
              {t('recipes.weightLine', { total: formatAmount(totals.weightG, i18n.language, 0), serving: formatAmount(totals.weightG / servings, i18n.language, 0) })}
            </AppText>
            {hideNumbers ? (
              <AppText variant="caption" tone="secondary">
                {t('recipes.wellbeingNote')}
              </AppText>
            ) : (
              <>
                {NUTRIENT_KEYS.map((k) => (
                  <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm }}>
                    <AppText variant="body">{t(LABEL_KEY[k])}</AppText>
                    <AppText variant="bodyStrong">{valueText(totals.perServing, k)}</AppText>
                  </View>
                ))}
                {NUTRIENT_KEYS.filter((k) => totals.missing[k].length > 0).map((k) => (
                  <AppText key={k} variant="caption" tone="secondary">
                    {t('recipes.missingLine', { value: t(LABEL_KEY[k]), names: totals.missing[k].join(', ') })}
                  </AppText>
                ))}
                <AppText variant="caption" tone="secondary">
                  {t('recipes.rawNote')}
                </AppText>
              </>
            )}
          </Card>
        ) : null}

        <Button label={t('recipes.save')} onPress={() => void onSave()} loading={busy} fullWidth size="lg" />
        {draft.id ? <Button label={t('recipes.delete')} icon="trash-outline" variant="danger" onPress={() => void onDelete()} /> : null}
      </StackScreen>
    </KeyboardAvoidingView>
  );
}
