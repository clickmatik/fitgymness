import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, IconButton, StackScreen, TextField } from '@/components/ui';
import { formatAmount } from '@/features/nutrition/components/format';
import { filterCustomFoods, type CustomFood } from '@/features/nutrition/domain/customFoods';
import { useCustomFoodsStore } from '@/features/nutrition/state/customFoodsStore';
import { useFoodSearchStore } from '@/features/nutrition/state/foodSearchStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

/** "Mis alimentos": the user's own foods. Choosing one opens the entry form with its values per 100 g. */
export default function CustomFoodsScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  // Opened from the nutrition tab (no entry form underneath): choosing opens a new entry.
  const params = useLocalSearchParams<{ date?: string; meal?: string }>();
  const foods = useCustomFoodsStore((s) => s.foods);
  const loaded = useCustomFoodsStore((s) => s.loaded);
  const error = useCustomFoodsStore((s) => s.error);
  const refresh = useCustomFoodsStore((s) => s.refresh);
  const chooseCustom = useFoodSearchStore((s) => s.chooseCustom);
  const hideNumbers = useSettingsStore((s) => s.wellbeingMode);
  const [query, setQuery] = useState('');

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const results = filterCustomFoods(foods, query);
  const onChoose = (food: CustomFood) => {
    chooseCustom(food);
    if (params.date) router.replace({ pathname: '/diary-entry', params: { date: params.date, meal: params.meal ?? 'breakfast', fromSearch: '1' } });
    else router.back();
  };
  const describe = (f: CustomFood) => {
    const parts: string[] = [];
    if (f.brand) parts.push(f.brand);
    if (!hideNumbers && f.per100g.kcal != null) parts.push(t('customFoods.kcalPer100', { value: formatAmount(f.per100g.kcal, i18n.language, 0) }));
    if (f.servingG != null) parts.push(t('customFoods.usual', { grams: formatAmount(f.servingG, i18n.language) }));
    return parts.join(' · ');
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
        {foods.length > 0 ? (
          <TextField label={t('customFoods.searchLabel')} value={query} onChangeText={setQuery} autoCorrect={false} maxLength={80} accessibilityLabel={t('customFoods.searchLabel')} />
        ) : null}
        <Button label={t('customFoods.new')} icon="add" variant="secondary" onPress={() => router.push('/custom-food-edit')} />
        {error ? (
          <AppText variant="caption" tone="danger">
            {t('errors.database')}
          </AppText>
        ) : null}
        {loaded && foods.length === 0 ? (
          <Card style={{ gap: spacing.sm }}>
            <AppText variant="bodyStrong">{t('customFoods.emptyTitle')}</AppText>
            <AppText variant="body" tone="secondary">
              {t('customFoods.emptyBody')}
            </AppText>
          </Card>
        ) : null}
        {foods.length > 0 && results.length === 0 ? (
          <AppText variant="body" tone="secondary">
            {t('customFoods.noResults')}
          </AppText>
        ) : null}
        {results.length > 0 ? (
          <Card style={{ paddingVertical: 0 }}>
            {results.map((f, i) => {
              const info = describe(f);
              return (
                <View key={f.id} style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('customFoods.chooseA11y', { name: f.name })}
                    accessibilityHint={info}
                    onPress={() => onChoose(f)}
                    style={({ pressed }) => ({ flex: 1, minHeight: touchTarget + 12, justifyContent: 'center', paddingVertical: spacing.sm, opacity: pressed ? 0.7 : 1 })}
                  >
                    <AppText variant="bodyStrong">{f.name}</AppText>
                    {info ? (
                      <AppText variant="caption" tone="secondary">
                        {info}
                      </AppText>
                    ) : null}
                  </Pressable>
                  <IconButton icon="create-outline" accessibilityLabel={t('customFoods.editA11y', { name: f.name })} onPress={() => router.push({ pathname: '/custom-food-edit', params: { id: f.id } })} />
                </View>
              );
            })}
          </Card>
        ) : null}
        <AppText variant="caption" tone="secondary">
          {t('customFoods.note')}
        </AppText>
      </StackScreen>
    </KeyboardAvoidingView>
  );
}
