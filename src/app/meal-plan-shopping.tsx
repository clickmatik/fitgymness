import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Icon, StackScreen } from '@/components/ui';
import { formatAmount } from '@/features/nutrition/components/format';
import { dateFromKey, localDateKey } from '@/features/nutrition/domain/dates';
import { shoppingFromPlan, weekFromParam } from '@/features/nutrition/domain/mealPlan';
import { SHOPPING_ITEMS_MAX } from '@/features/nutrition/domain/shopping';
import { useMealPlanStore } from '@/features/nutrition/state/mealPlanStore';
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
  const [excluded, setExcluded] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void load(week);
    void refreshRecipes();
  }, [load, refreshRecipes, week]);

  const planned = items.filter((i) => i.recipeId);
  const result = shoppingFromPlan(items, recipes, excluded);
  const all = shoppingFromPlan(items, recipes);

  const toggle = (id: string) =>
    setExcluded((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const onAdd = async () => {
    if (result.additions.length === 0) return;
    setBusy(true);
    const res = await add(result.additions, t('mealPlan.title'));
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
      <Button
        label={t('mealPlan.shoppingAdd', { count: planned.filter((i) => !excluded.has(i.id)).length })}
        icon="cart-outline"
        size="lg"
        fullWidth
        loading={busy}
        disabled={result.additions.length === 0}
        onPress={() => void onAdd()}
      />
    </StackScreen>
  );
}
