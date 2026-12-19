import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, FeatureRow, StackScreen } from '@/components/ui';
import { localDateKey } from '@/features/nutrition/domain/dates';
import { cookWithPantry } from '@/features/nutrition/domain/pantry';
import { usePantryStore } from '@/features/nutrition/state/pantryStore';
import { useRecipesStore } from '@/features/nutrition/state/recipesStore';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * "Cook with what you have": your recipes ranked by how many ingredients you have at home
 * (pantry, items past their date not counted). Quantities are not checked: a suggestion only.
 */
export default function CookWithPantryScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const recipes = useRecipesStore((s) => s.recipes);
  const pantry = usePantryStore((s) => s.items);
  const recipesLoaded = useRecipesStore((s) => s.loaded);
  const pantryLoaded = usePantryStore((s) => s.loaded);
  const loaded = recipesLoaded && pantryLoaded;
  const refreshRecipes = useRecipesStore((s) => s.refresh);
  const refreshPantry = usePantryStore((s) => s.refresh);
  useFocusEffect(
    useCallback(() => {
      void refreshRecipes();
      void refreshPantry();
    }, [refreshRecipes, refreshPantry]),
  );
  const options = cookWithPantry(recipes, pantry, localDateKey(new Date()), i18n.language);

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.md }}>
      <AppText variant="body" tone="secondary">
        {t('cook.intro')}
      </AppText>
      {!loaded ? null : recipes.length === 0 ? (
        <Card style={{ gap: spacing.md }}>
          <AppText variant="body" tone="secondary">
            {t('cook.noRecipes')}
          </AppText>
          <Button label={t('cook.createRecipe')} icon="add" variant="secondary" onPress={() => router.push('/recipe-edit')} />
        </Card>
      ) : options.length === 0 ? (
        <Card>
          <AppText variant="body" tone="secondary">
            {pantry.length === 0 ? t('cook.emptyPantry') : t('cook.noMatch')}
          </AppText>
        </Card>
      ) : (
        <Card style={{ paddingVertical: 0 }}>
          {options.map((o, i) => (
            <View key={o.recipeId} style={i > 0 ? { borderTopWidth: 1, borderTopColor: colors.border } : undefined}>
              <FeatureRow
                icon={o.missing.length === 0 ? 'checkmark-circle-outline' : 'restaurant-outline'}
                title={o.name}
                description={[
                  t('cook.have', { have: o.have, total: o.total }),
                  o.missing.length ? t('cook.missing', { list: o.missing.slice(0, 5).join(', ') + (o.missing.length > 5 ? '…' : '') }) : t('cook.allThere'),
                ].join(' · ')}
                badge={o.usesSoon ? { kind: 'sample', label: t('cook.useSoon') } : undefined}
                onPress={() => router.push({ pathname: '/shopping-recipe', params: { id: o.recipeId, from: 'recipes' } })}
                accessibilityHint={t('cook.openHint')}
              />
            </View>
          ))}
        </Card>
      )}
      <AppText variant="caption" tone="tertiary">
        {t('cook.note')}
      </AppText>
    </StackScreen>
  );
}
