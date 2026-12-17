import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Icon, StackScreen } from '@/components/ui';
import { formatAmount } from '@/features/nutrition/components/format';
import { PantryToggle } from '@/features/nutrition/components/PantryToggle';
import { shoppingQuantityText } from '@/features/nutrition/components/shoppingFormat';
import { dateFromKey, localDateKey } from '@/features/nutrition/domain/dates';
import { shoppingFromPlan, weekFromParam } from '@/features/nutrition/domain/mealPlan';
import { subtractPantry } from '@/features/nutrition/domain/pantry';
import { SHOPPING_ITEMS_MAX } from '@/features/nutrition/domain/shopping';
import { useMealPlanStore } from '@/features/nutrition/state/mealPlanStore';
import { usePantryStore } from '@/features/nutrition/state/pantryStore';
import { useRecipesStore } from '@/features/nutrition/state/recipesStore';
import { useShoppingStore } from '@/features/nutrition/state/shoppingStore';
import { notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

/** Sends the ingredients of the week's planned recipes to the shopping list. */
export default function MealPlanShoppingScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const lang = i18n.language;
  const params = useLocalSearchParams<{ week?: string }>();
  const week = weekFromParam(params.week, localDateKey(new Date()));
  const items = useMealPlanStore((s) => (s.week === week ? s.items : []));
  const loaded = useMealPlanStore((s) => s.week === week && s.loaded);
  const load = useMealPlanStore((s) => s.load);
  const recipes = useRecipesStore((s) => s.recipes);
  const refreshRecipes = useRecipesStore((s) => s.refresh);
  const add = useShoppingStore((s) => s.add);
  const pantry = usePantryStore((s) => s.items);
  const refreshPantry = usePantryStore((s) => s.refresh);
  const [usePantry, setUsePantry] = useState(true);
  const [excluded, setExcluded] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void load(week);
    void refreshRecipes();
    void refreshPantry();
  }, [load, refreshRecipes, refreshPantry, week]);

  const planned = items.filter((i) => i.recipeId);
  const result = shoppingFromPlan(items, recipes, excluded);
  const all = shoppingFromPlan(items, recipes);
  const covers = subtractPantry(result.additions, usePantry ? pantry : [], localDateKey(new Date()));
  const toAdd = covers.flatMap((c) => (c.addition ? [c.addition] : []));
  // "Lentejas (300 g)" for each line the pantry covers fully or in part; "Sal" when it has some.
  const coveredNames = [
    ...new Set(
      covers.flatMap((c, i) => {
        const line = result.additions[i];
        if (!c.have || !line) return [];
        const amount = c.have.amount != null && c.have.unit ? shoppingQuantityText({ amount: c.have.amount, unit: c.have.unit }, t, lang) : null;
        return [amount ? `${line.name} (${amount})` : line.name];
      }),
    ),
  ];

  const toggle = (id: string) =>
    setExcluded((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const onAdd = async () => {
    if (toAdd.length === 0) return;
    setBusy(true);
    const res = await add(toAdd, t('mealPlan.title'));
    setBusy(false);
    if (!res.ok) return notify(t('shopping.saveFailed'), res.reason === 'limit' ? t('shopping.limit', { max: SHOPPING_ITEMS_MAX }) : t('errors.database'));
    router.replace('/shopping');
  };

  if (!loaded) return <StackScreen>{null}</StackScreen>;

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
      <AppText variant="body" tone="secondary">
        {t('mealPlan.shoppingIntro')}
      </AppText>
      {planned.length === 0 ? (
        <AppText variant="body" tone="secondary">
          {t('mealPlan.shoppingNone')}
        </AppText>
      ) : (
        <Card style={{ paddingVertical: 0 }} testID="plan-shopping-items">
          {planned.map((i, n) => {
            const checked = !excluded.has(i.id);
            const day = new Intl.DateTimeFormat(lang, { weekday: 'short', day: 'numeric' }).format(dateFromKey(i.date));
            const name = recipes.find((r) => r.id === i.recipeId)?.name ?? i.title;
            const label = `${day} · ${t(`nutrition.meals.${i.meal}`)} · ${name} · ${t('recipes.servings', { count: i.servings, formatted: formatAmount(i.servings, lang, 2) })}`;
            return (
              <Pressable
                key={i.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                aria-checked={checked}
                accessibilityLabel={label}
                onPress={() => toggle(i.id)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget + 8, borderTopWidth: n === 0 ? 0 : 1, borderTopColor: colors.border }}
              >
                <Icon name={checked ? 'checkbox' : 'square-outline'} size={24} color={checked ? colors.accentText : colors.textSecondary} />
                <AppText variant="body" style={{ flex: 1 }}>
                  {label}
                </AppText>
              </Pressable>
            );
          })}
        </Card>
      )}
      {all.missing.length > 0 ? (
        <AppText variant="caption" tone="warning">
          {t('mealPlan.shoppingMissing', { names: all.missing.join(', ') })}
        </AppText>
      ) : null}
      {all.freeText > 0 ? (
        <AppText variant="caption" tone="secondary">
          {t('mealPlan.shoppingFreeText', { count: all.freeText })}
        </AppText>
      ) : null}
      <AppText variant="caption" tone="secondary">
        {t('mealPlan.shoppingNote')}
      </AppText>
      {pantry.length > 0 ? <PantryToggle value={usePantry} onChange={setUsePantry} /> : null}
      {coveredNames.length > 0 ? (
        <AppText variant="caption" tone="accent" accessibilityLiveRegion="polite">
          {t('shopping.pantryCovered', { names: coveredNames.join(', ') })}
        </AppText>
      ) : null}
      <Button
        label={t('mealPlan.shoppingAdd', { count: planned.filter((i) => !excluded.has(i.id)).length })}
        icon="cart-outline"
        size="lg"
        fullWidth
        loading={busy}
        disabled={toAdd.length === 0}
        onPress={() => void onAdd()}
      />
    </StackScreen>
  );
}
