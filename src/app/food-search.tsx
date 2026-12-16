import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Icon, StackScreen, TextField } from '@/components/ui';
import { entrySummary } from '@/features/nutrition/components/MealSection';
import { normalizeQuery, type FoodProduct } from '@/features/nutrition/domain/foodSearch';
import { useFoodSearchStore } from '@/features/nutrition/state/foodSearchStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';
import { DietaryNotice, useDietaryWarnings } from '@/features/nutrition/components/DietaryNotice';

const OFF_HOME = 'https://world.openfoodfacts.org';

export default function FoodSearchScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const status = useFoodSearchStore((s) => s.status);
  const lastQuery = useFoodSearchStore((s) => s.lastQuery);
  const search = useFoodSearchStore((s) => s.search);
  const choose = useFoodSearchStore((s) => s.choose);
  const hideNumbers = useSettingsStore((s) => s.wellbeingMode);
  const [query, setQuery] = useState(lastQuery ?? '');
  // Opened from the nutrition tab (no entry form underneath): the pick opens a new entry.
  const params = useLocalSearchParams<{ date?: string; meal?: string }>();
  const canSearch = normalizeQuery(query) != null && status.kind !== 'loading';

  const onSearch = () => {
    if (canSearch) void search(query, i18n.language);
  };
  const onChoose = (product: FoodProduct) => {
    choose(product);
    if (params.date) router.replace({ pathname: '/diary-entry', params: { date: params.date, meal: params.meal ?? 'breakfast', fromSearch: '1' } });
    else router.back();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StackScreen>
        <View style={{ gap: spacing.md }}>
          <TextField
            label={t('nutrition.foodSearch.label')}
            placeholder={t('nutrition.foodSearch.placeholder')}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={onSearch}
            returnKeyType="search"
            autoFocus
            autoCorrect={false}
            maxLength={80}
          />
          <Button label={t('nutrition.foodSearch.button')} icon="search-outline" fullWidth disabled={!canSearch} onPress={onSearch} />
          <AppText variant="caption" tone="secondary">
            {t('nutrition.foodSearch.privacyNote')}
          </AppText>
        </View>

        <View accessibilityLiveRegion="polite" style={{ marginTop: spacing.lg, gap: spacing.md }}>
          {status.kind === 'loading' ? (
            <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
              <ActivityIndicator color={colors.accentText} />
              <AppText variant="body" tone="secondary">
                {t('nutrition.foodSearch.loading')}
              </AppText>
            </View>
          ) : status.kind === 'error' ? (
            <AppText variant="body" tone="warning">
              {t(`nutrition.foodSearch.errors.${status.error}`)}
            </AppText>
          ) : status.kind === 'throttled' ? (
            <AppText variant="body" tone="warning">
              {t('nutrition.foodSearch.throttled', { seconds: status.retryInSeconds })}
            </AppText>
          ) : status.kind === 'results' && status.products.length === 0 ? (
            <AppText variant="body" tone="secondary">
              {t('nutrition.foodSearch.noResults')}
            </AppText>
          ) : status.kind === 'results' ? (
            <>
              <AppText variant="caption" tone="secondary">
                {t('nutrition.foodSearch.resultsCount', { shown: status.products.length, total: status.total })}
              </AppText>
              {status.products.map((p) => (
                <ResultRow key={p.code} product={p} hideNumbers={hideNumbers} onPress={() => onChoose(p)} />
              ))}
            </>
          ) : null}
        </View>

        <Card style={{ marginTop: spacing.xl, gap: spacing.xs }}>
          <AppText variant="caption" tone="secondary">
            {t('nutrition.foodSearch.attribution')}
          </AppText>
          <Button label={t('nutrition.foodSearch.offLink')} variant="ghost" icon="open-outline" onPress={() => void Linking.openURL(OFF_HOME)} />
        </Card>
      </StackScreen>
    </KeyboardAvoidingView>
  );
}

function ResultRow({ product, hideNumbers, onPress }: { product: FoodProduct; hideNumbers: boolean; onPress: () => void }) {
  const { t, i18n } = useTranslation();
  const { colors, radii, spacing } = useTheme();
  const details = [product.brand, product.quantity].filter(Boolean).join(' · ');
  const numbers = hideNumbers ? '' : entrySummary(product.per100g, t, i18n.language);
  const numbersLine = numbers ? t('nutrition.foodSearch.per100', { summary: numbers }) : '';
  const { lines: dietaryLines } = useDietaryWarnings(product.dietary);
  const label = [product.name, ...dietaryLines, details, numbersLine, product.needsCheck && !hideNumbers ? t('nutrition.foodSearch.needsCheckShort') : ''].filter(Boolean).join('. ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={t('nutrition.foodSearch.chooseHint')}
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
          {product.name}
        </AppText>
      </View>
      <DietaryNotice info={product.dietary} compact />
      {product.needsCheck && !hideNumbers ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <Icon name="alert-circle-outline" size={16} color={colors.warning} />
          <AppText variant="caption" tone="warning">
            {t('nutrition.foodSearch.needsCheckShort')}
          </AppText>
        </View>
      ) : null}
      {details ? (
        <AppText variant="caption" tone="secondary">
          {details}
        </AppText>
      ) : null}
      {numbersLine ? (
        <AppText variant="caption" tone="secondary">
          {numbersLine}
        </AppText>
      ) : null}
    </Pressable>
  );
}
