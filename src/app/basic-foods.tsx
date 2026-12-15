import { router, useLocalSearchParams } from 'expo-router';
import type { TFunction } from 'i18next';
import { useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Chip, StackScreen, TextField } from '@/components/ui';
import { formatAmount } from '@/features/nutrition/components/format';
import {
  CIQUAL_CITATION,
  CIQUAL_GROUPS,
  CIQUAL_URL,
  displayValue,
  foodName,
  searchBasicFoods,
  type CiqualFood,
  type CiqualGroup,
  type CiqualValue,
} from '@/features/nutrition/domain/basicFoods';
import { CIQUAL_FOODS } from '@/features/nutrition/domain/ciqualFoods.generated';
import { useFoodSearchStore } from '@/features/nutrition/state/foodSearchStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

/** Verified basic foods (Anses-Ciqual 2025). Searched on the device: nothing is sent anywhere. */
export default function BasicFoodsScreen() {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const chooseBasic = useFoodSearchStore((s) => s.chooseBasic);
  const hideNumbers = useSettingsStore((s) => s.wellbeingMode);
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<CiqualGroup | null>(null);
  // Opened from the nutrition tab (no entry form underneath): the pick opens a new entry.
  const params = useLocalSearchParams<{ date?: string; meal?: string }>();
  const results = searchBasicFoods(CIQUAL_FOODS, query, i18n.language, group);

  const onChoose = (food: CiqualFood) => {
    chooseBasic(food);
    if (params.date) router.replace({ pathname: '/diary-entry', params: { date: params.date, meal: params.meal ?? 'breakfast', fromSearch: '1' } });
    else router.back();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StackScreen>
        <View style={{ gap: spacing.md }}>
          <TextField
            label={t('nutrition.basicFoods.label')}
            placeholder={t('nutrition.basicFoods.placeholder')}
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
            autoCorrect={false}
            maxLength={80}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
            <Chip label={t('nutrition.basicFoods.groups.all')} selected={group == null} onPress={() => setGroup(null)} />
            {CIQUAL_GROUPS.map((g) => (
              <Chip key={g} label={t(`nutrition.basicFoods.groups.${g}`)} selected={group === g} onPress={() => setGroup(group === g ? null : g)} />
            ))}
          </ScrollView>
          <AppText variant="caption" tone="secondary">
            {t('nutrition.basicFoods.intro')}
          </AppText>
        </View>

        <View accessibilityLiveRegion="polite" style={{ marginTop: spacing.lg, gap: spacing.sm }}>
          {results.length === 0 ? (
            <AppText variant="body" tone="secondary">
              {t('nutrition.basicFoods.noResults')}
            </AppText>
          ) : (
            results.map((f) => <FoodRow key={f.code} food={f} hideNumbers={hideNumbers} onPress={() => onChoose(f)} />)
          )}
        </View>

        <Card style={{ marginTop: spacing.xl, gap: spacing.xs }}>
          <AppText variant="caption" tone="secondary">
            {t('nutrition.basicFoods.attribution', { citation: CIQUAL_CITATION })}
          </AppText>
          <Button label={t('nutrition.basicFoods.ciqualLink')} variant="ghost" icon="open-outline" onPress={() => void Linking.openURL(CIQUAL_URL)} />
        </Card>
      </StackScreen>
    </KeyboardAvoidingView>
  );
}

/** "12,3 g", "< 0,5 g", "trazas" or "—" (not known). */
function valueText(v: CiqualValue, unit: string, t: TFunction, language: string): string {
  const d = displayValue(v);
  if (d.kind === 'number') return `${formatAmount(d.value, language, 2)}${unit}`; // as published (3 significant digits)
  if (d.kind === 'below') return t('nutrition.basicFoods.below', { value: `${formatAmount(d.limit, language)}${unit}` });
  if (d.kind === 'traces') return t('nutrition.basicFoods.traces');
  return t('nutrition.basicFoods.unknown');
}

function FoodRow({ food, hideNumbers, onPress }: { food: CiqualFood; hideNumbers: boolean; onPress: () => void }) {
  const { t, i18n } = useTranslation();
  const { colors, radii, spacing } = useTheme();
  const lang = i18n.language;
  const name = foodName(food, lang);
  const state = t(`nutrition.basicFoods.states.${food.state}`);
  const numbers = hideNumbers
    ? ''
    : t('nutrition.foodSearch.per100', {
        summary: [
          `${valueText(food.kcal, '', t, lang)} ${t('nutrition.kcal')}`,
          `${t('nutrition.proteinShort')} ${valueText(food.proteinG, ' g', t, lang)}`,
          `${t('nutrition.carbsShort')} ${valueText(food.carbsG, ' g', t, lang)}`,
          `${t('nutrition.fatShort')} ${valueText(food.fatG, ' g', t, lang)}`,
        ].join(' · '),
      });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[name, state, numbers].filter(Boolean).join('. ')}
      accessibilityHint={t('nutrition.basicFoods.chooseHint')}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: touchTarget,
        padding: spacing.md,
        borderRadius: radii.md,
        backgroundColor: pressed ? colors.surfaceElevated : colors.surface,
        gap: spacing.xs,
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
        <AppText variant="bodyStrong" style={{ flex: 1 }}>
          {name}
        </AppText>
        <View style={{ paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radii.pill, backgroundColor: colors.surfaceElevated }}>
          <AppText variant="caption" tone="secondary" style={{ fontWeight: '700' }}>
            {state}
          </AppText>
        </View>
      </View>
      {numbers ? (
        <AppText variant="caption" tone="secondary">
          {numbers}
        </AppText>
      ) : null}
    </Pressable>
  );
}
