import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, IconButton, StackScreen, TextField } from '@/components/ui';
import { formatAmount } from '@/features/nutrition/components/format';
import { filterRecipes, recipeTotals, RECIPES_MAX, type Recipe } from '@/features/nutrition/domain/recipes';
import { useRecipesStore } from '@/features/nutrition/state/recipesStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { useTheme } from '@/theme/ThemeProvider';

/** "Mis recetas": dishes the user cooks. Log servings of one, or open it to edit. */
export default function RecipesScreen() {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  // Day and meal the diary was showing; the log screen starts from them.
  const params = useLocalSearchParams<{ date?: string; meal?: string }>();
  const recipes = useRecipesStore((s) => s.recipes);
  const loaded = useRecipesStore((s) => s.loaded);
  const error = useRecipesStore((s) => s.error);
  const refresh = useRecipesStore((s) => s.refresh);
  const hideNumbers = useSettingsStore((s) => s.wellbeingMode);
  const [query, setQuery] = useState('');

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const results = filterRecipes(recipes, query);
  const describe = (r: Recipe) => {
    const parts = [t('recipes.servings', { count: r.servings, formatted: formatAmount(r.servings, i18n.language, 0) })];
    const kcal = recipeTotals(r.ingredients, r.servings).perServing.kcal;
    if (!hideNumbers && kcal != null) parts.push(t('recipes.kcalPerServing', { value: formatAmount(kcal, i18n.language, 0) }));
    return parts.join(' · ');
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
        {recipes.length > 0 ? (
          <TextField label={t('recipes.searchLabel')} value={query} onChangeText={setQuery} autoCorrect={false} maxLength={80} accessibilityLabel={t('recipes.searchLabel')} />
        ) : null}
        <Button
          label={t('recipes.new')}
          icon="add"
          variant="secondary"
          disabled={recipes.length >= RECIPES_MAX}
          onPress={() => router.push('/recipe-edit')}
        />
        {recipes.length >= RECIPES_MAX ? (
          <AppText variant="caption" tone="secondary">
            {t('recipes.limit', { max: RECIPES_MAX })}
          </AppText>
        ) : null}
        {error ? (
          <AppText variant="caption" tone="danger">
            {t('errors.database')}
          </AppText>
        ) : null}

        {loaded && recipes.length === 0 ? (
          <Card style={{ gap: spacing.sm }}>
            <AppText variant="bodyStrong">{t('recipes.emptyTitle')}</AppText>
            <AppText variant="body" tone="secondary">
              {t('recipes.emptyBody')}
            </AppText>
          </Card>
        ) : null}
        {recipes.length > 0 && results.length === 0 ? (
          <AppText variant="body" tone="secondary">
            {t('recipes.noResults')}
          </AppText>
        ) : null}

        {results.map((r) => (
          <Card key={r.id} style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <AppText variant="heading">{r.name}</AppText>
                <AppText variant="caption" tone="secondary">
                  {describe(r)}
                </AppText>
              </View>
              <IconButton
                icon="cart-outline"
                accessibilityLabel={t('shopping.addFromRecipeA11y', { name: r.name })}
                onPress={() => router.push({ pathname: '/shopping-recipe', params: { id: r.id, from: 'recipes' } })}
              />
              <IconButton icon="create-outline" accessibilityLabel={t('recipes.editA11y', { name: r.name })} onPress={() => router.push({ pathname: '/recipe-edit', params: { id: r.id } })} />
            </View>
            <AppText variant="body" tone="secondary" numberOfLines={3}>
              {r.ingredients.map((i) => i.name).join(', ')}
            </AppText>
            <Button
              label={t('recipes.log')}
              accessibilityLabel={t('recipes.logA11y', { name: r.name })}
              icon="add"
              variant="secondary"
              onPress={() => router.push({ pathname: '/recipe-log', params: { id: r.id, ...(params.date ? { date: params.date } : {}), ...(params.meal ? { meal: params.meal } : {}) } })}
            />
          </Card>
        ))}

        <AppText variant="caption" tone="secondary">
          {t('recipes.note')}
        </AppText>
      </StackScreen>
    </KeyboardAvoidingView>
  );
}
