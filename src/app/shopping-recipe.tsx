import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Chip, Icon, StackScreen, TextField } from '@/components/ui';
import { formatAmount } from '@/features/nutrition/components/format';
import { PantryToggle } from '@/features/nutrition/components/PantryToggle';
import { shoppingQuantityText } from '@/features/nutrition/components/shoppingFormat';
import { localDateKey } from '@/features/nutrition/domain/dates';
import { subtractPantry, type PantryCover } from '@/features/nutrition/domain/pantry';
import { type Recipe } from '@/features/nutrition/domain/recipes';
import { additionsFromRecipe, BUY_SERVINGS_MAX, BUY_SERVINGS_MIN, parseServingsToBuy, SHOPPING_ITEMS_MAX } from '@/features/nutrition/domain/shopping';
import { usePantryStore } from '@/features/nutrition/state/pantryStore';
import { useRecipesStore } from '@/features/nutrition/state/recipesStore';
import { useShoppingStore } from '@/features/nutrition/state/shoppingStore';
import { notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

/** Adds a recipe's ingredients to the shopping list, scaled to the servings to cook. */
export default function ShoppingRecipeScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  // `from=recipes`: opened from "Mis recetas"; after adding, show the list instead of going back.
  const params = useLocalSearchParams<{ id?: string; from?: string }>();
  const recipes = useRecipesStore((s) => s.recipes);
  const loaded = useRecipesStore((s) => s.loaded);
  const refresh = useRecipesStore((s) => s.refresh);
  const [chosenId, setChosenId] = useState<string | null>(params.id ?? null);
  const recipe = recipes.find((r) => r.id === chosenId) ?? null;

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (!loaded) return <StackScreen>{null}</StackScreen>;

  if (!recipe) {
    return (
      <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
        {chosenId ? (
          <AppText variant="body" tone="secondary">
            {t('recipes.notFound')}
          </AppText>
        ) : null}
        {recipes.length === 0 ? (
          <Card style={{ gap: spacing.sm }}>
            <AppText variant="bodyStrong">{t('shopping.noRecipesTitle')}</AppText>
            <AppText variant="body" tone="secondary">
              {t('shopping.noRecipesBody')}
            </AppText>
            <Button label={t('recipes.new')} icon="add" variant="secondary" onPress={() => router.push('/recipe-edit')} />
          </Card>
        ) : (
          <>
            <AppText variant="body" tone="secondary">
              {t('shopping.chooseRecipe')}
            </AppText>
            <Card style={{ paddingVertical: 0 }}>
              {recipes.map((r, i) => (
                <Pressable
                  key={r.id}
                  accessibilityRole="button"
                  accessibilityLabel={r.name}
                  onPress={() => setChosenId(r.id)}
                  style={({ pressed }) => ({ minHeight: touchTarget + 8, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border, opacity: pressed ? 0.7 : 1 })}
                >
                  <AppText variant="bodyStrong" style={{ flex: 1 }}>
                    {r.name}
                  </AppText>
                  <Icon name="chevron-forward" size={18} color={colors.textSecondary} />
                </Pressable>
              ))}
            </Card>
          </>
        )}
      </StackScreen>
    );
  }

  return <RecipeToList key={recipe.id} recipe={recipe} fromRecipes={params.from === 'recipes'} />;
}

function RecipeToList({ recipe, fromRecipes }: { recipe: Recipe; fromRecipes: boolean }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  const { colors, spacing } = useTheme();
  const add = useShoppingStore((s) => s.add);
  const pantry = usePantryStore((s) => s.items);
  const refreshPantry = usePantryStore((s) => s.refresh);
  const [usePantry, setUsePantry] = useState(true);
  const [servingsText, setServingsText] = useState(() => formatAmount(recipe.servings, language, 2));
  const [excluded, setExcluded] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState(false);
  const servings = parseServingsToBuy(servingsText);
  const lines = additionsFromRecipe(recipe.ingredients, recipe.servings, servings ?? recipe.servings);
  // Pantry subtraction runs over the ticked lines only, in recipe order.
  const ticked = recipe.ingredients.flatMap((ing, i) => (excluded.has(ing.id) || !lines[i] ? [] : [{ id: ing.id, line: lines[i] }]));
  const covers = subtractPantry(
    ticked.map((x) => x.line),
    usePantry ? pantry : [],
    localDateKey(new Date()),
  );
  const coverById = new Map<string, PantryCover>(ticked.map((x, i) => [x.id, covers[i] as PantryCover]));
  const chosen = covers.flatMap((c) => (c.addition ? [c.addition] : []));

  useEffect(() => {
    void refreshPantry();
  }, [refreshPantry]);
  const quick = [...new Set([recipe.servings, recipe.servings * 2])].filter((n) => n <= BUY_SERVINGS_MAX);

  const toggle = (id: string) =>
    setExcluded((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const onAdd = async () => {
    if (servings == null || chosen.length === 0) return;
    setBusy(true);
    const res = await add(chosen, recipe.name);
    setBusy(false);
    if (!res.ok) return notify(t('shopping.saveFailed'), res.reason === 'limit' ? t('shopping.limit', { max: SHOPPING_ITEMS_MAX }) : t('errors.database'));
    if (fromRecipes) router.replace('/shopping');
    else router.back();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
        <View style={{ gap: spacing.xs }}>
          <AppText variant="heading">{recipe.name}</AppText>
          <AppText variant="caption" tone="secondary">
            {t('recipes.makes', { servings: t('recipes.servings', { count: recipe.servings, formatted: formatAmount(recipe.servings, language, 0) }) })}
          </AppText>
        </View>
        <View style={{ gap: spacing.sm }}>
          <AppText variant="caption" tone="secondary">
            {t('shopping.servingsQuestion')}
          </AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {quick.map((n) => (
              <Chip
                key={n}
                label={formatAmount(n, language, 2)}
                accessibilityLabel={t('recipes.servings', { count: n, formatted: formatAmount(n, language, 2) })}
                selected={servings === n}
                onPress={() => setServingsText(formatAmount(n, language, 2))}
              />
            ))}
          </View>
          <TextField
            label={t('shopping.servingsToBuy')}
            value={servingsText}
            onChangeText={setServingsText}
            keyboardType="decimal-pad"
            maxLength={6}
            accessibilityLabel={t('shopping.servingsToBuy')}
            error={servings == null ? t('shopping.error.servings', { min: formatAmount(BUY_SERVINGS_MIN, language), max: BUY_SERVINGS_MAX }) : null}
          />
        </View>

        <Card style={{ paddingVertical: 0 }} testID="shopping-recipe-lines">
          {recipe.ingredients.map((ing, i) => {
            const checked = !excluded.has(ing.id);
            const cover = coverById.get(ing.id);
            const line = cover ? cover.addition : lines[i];
            const quantity = line ? shoppingQuantityText(line, t, language) : null;
            const have = cover?.have ? (cover.have.amount != null && cover.have.unit ? t('shopping.pantryHave', { amount: shoppingQuantityText({ amount: cover.have.amount, unit: cover.have.unit }, t, language) }) : t('shopping.pantrySome')) : null;
            return (
              <Pressable
                key={ing.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                aria-checked={checked}
                accessibilityLabel={[ing.name, quantity, have].filter(Boolean).join(', ')}
                onPress={() => toggle(ing.id)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget + 8, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border }}
              >
                <Icon name={checked ? 'checkbox' : 'square-outline'} size={24} color={checked ? colors.accentText : colors.textSecondary} />
                <View style={{ flex: 1, gap: 2, paddingVertical: spacing.xs }}>
                  <AppText variant="body">{ing.name}</AppText>
                  {have ? (
                    <AppText variant="caption" tone="accent">
                      {have}
                    </AppText>
                  ) : null}
                </View>
                {quantity ? (
                  <AppText variant="caption" tone="secondary" tabular>
                    {quantity}
                  </AppText>
                ) : null}
              </Pressable>
            );
          })}
        </Card>
        <AppText variant="caption" tone="secondary">
          {t('shopping.recipeNote')}
        </AppText>
        {pantry.length > 0 ? <PantryToggle value={usePantry} onChange={setUsePantry} /> : null}
        <Button
          label={t('shopping.addLines', { count: chosen.length })}
          icon="cart-outline"
          size="lg"
          fullWidth
          loading={busy}
          disabled={servings == null || chosen.length === 0}
          onPress={() => void onAdd()}
        />
      </StackScreen>
    </KeyboardAvoidingView>
  );
}
