import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, FeatureRow, ListGroup, SectionHeader, TabScreen } from '@/components/ui';
import { WaterCard } from '@/features/hydration/components/WaterCard';
import { DaySwitcher } from '@/features/nutrition/components/DaySwitcher';
import { DayTotalsCard } from '@/features/nutrition/components/DayTotalsCard';
import { MealSection } from '@/features/nutrition/components/MealSection';
import { mealForTime } from '@/features/nutrition/domain/dates';
import { groupByMeal, sumNutrients } from '@/features/nutrition/domain/nutrients';
import { MEAL_TYPES, type MealType } from '@/features/nutrition/domain/types';
import { useDiaryStore } from '@/features/nutrition/state/diaryStore';
import { useFoodSearchStore } from '@/features/nutrition/state/foodSearchStore';
import { useNutritionGoalsStore } from '@/features/nutrition/state/nutritionGoalsStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * Nutrition hub: manual food diary (local-first, synced when signed in).
 * Daily targets come from the calculator (local only). Logging from basic foods (Ciqual), Open Food Facts search and barcode; AI logging later.
 */
export default function NutritionScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const wellbeingMode = useSettingsStore((s) => s.wellbeingMode);
  const date = useDiaryStore((s) => s.date);
  const entries = useDiaryStore((s) => s.entries);
  const error = useDiaryStore((s) => s.error);
  const refresh = useDiaryStore((s) => s.refresh);
  const shiftDate = useDiaryStore((s) => s.shiftDate);
  const goToToday = useDiaryStore((s) => s.goToToday);
  const targets = useNutritionGoalsStore((s) => s.targets);
  const openCalculator = () => router.push('/nutrition-calculator');
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const byMeal = groupByMeal(entries);
  const add = (meal: MealType) => router.push({ pathname: '/diary-entry', params: { date, meal } });
  const open = (id: string) => router.push({ pathname: '/diary-entry', params: { date, id } });
  const p = (phase: number | string) => ({ kind: 'planned' as const, label: t('common.phase', { phase }) });

  return (
    <TabScreen title={t('nutrition.title')}>
      <DaySwitcher date={date} onShift={(d) => void shiftDate(d)} onToday={() => void goToToday()} />
      <View style={{ gap: spacing.md, marginTop: spacing.md }}>
        {wellbeingMode ? (
          <AppText variant="caption" tone="secondary">
            {t('nutrition.wellbeingOn')}
          </AppText>
        ) : (
          <DayTotalsCard totals={sumNutrients(entries)} targets={targets} onSetGoals={openCalculator} />
        )}
        {error ? (
          <AppText variant="caption" tone="danger">
            {t('errors.database')}
          </AppText>
        ) : null}
        {MEAL_TYPES.map((meal) => (
          <MealSection key={meal} meal={meal} entries={byMeal[meal]} hideNumbers={wellbeingMode} onAdd={() => add(meal)} onOpen={open} onSave={() => router.push({ pathname: '/saved-meal-new', params: { meal } })}
            onCopy={() => router.push({ pathname: '/copy-meal', params: { date, meal } })}
            onWrite={() => router.push({ pathname: '/text-log', params: { date, meal } })}
          />
        ))}
        <AppText variant="caption" tone="secondary">
          {t('nutrition.diaryBody')}
        </AppText>
      </View>

      <SectionHeader title={t('hydration.title')} />
      <WaterCard date={date} />

      <SectionHeader title={t('nutrition.logMethods')} />
      <ListGroup>
        <FeatureRow
          icon="create-outline"
          title={t('customFoods.title')}
          description={t('customFoods.rowDesc')}
          onPress={() => router.push({ pathname: '/custom-foods', params: { date, meal: mealForTime(new Date()) } })}
        />
        <FeatureRow
          icon="bookmark-outline"
          title={t('savedMeals.title')}
          description={t('savedMeals.rowDesc')}
          onPress={() => router.push({ pathname: '/saved-meals', params: { date, meal: mealForTime(new Date()) } })}
        />
        <FeatureRow
          icon="restaurant-outline"
          title={t('recipes.title')}
          description={t('recipes.rowDesc')}
          onPress={() => router.push({ pathname: '/recipes', params: { date, meal: mealForTime(new Date()) } })}
        />
        <FeatureRow icon="calendar-outline" title={t('mealPlan.title')} description={t('mealPlan.rowDesc')} onPress={() => router.push('/meal-plan')} />
        <FeatureRow icon="cart-outline" title={t('shopping.title')} description={t('shopping.rowDesc')} onPress={() => router.push('/shopping')} />
        <FeatureRow icon="file-tray-stacked-outline" title={t('pantry.title')} description={t('pantry.rowDesc')} onPress={() => router.push('/pantry')} />
        <FeatureRow
          icon="leaf-outline"
          title={t('nutrition.basicFoods.open')}
          description={t('nutrition.basicFoods.rowDesc')}
          onPress={() => router.push({ pathname: '/basic-foods', params: { date, meal: mealForTime(new Date()) } })}
        />
        <FeatureRow
          icon="search-outline"
          title={t('nutrition.foodSearch.open')}
          description={t('nutrition.foodSearch.rowDesc')}
          onPress={() => router.push({ pathname: '/food-search', params: { date, meal: mealForTime(new Date()) } })}
        />
        <FeatureRow
          icon="barcode-outline"
          title={t('nutrition.barcodeScan.open')}
          description={t('nutrition.barcodeScan.rowDesc')}
          onPress={() => {
            useFoodSearchStore.getState().resetLookup();
            router.push({ pathname: '/barcode-scan', params: { date, meal: mealForTime(new Date()) } });
          }}
        />
        <FeatureRow icon="camera-outline" title={t('nutrition.photo')} description={t('nutrition.photoDesc')} badge={{ kind: 'pro', label: t('nutrition.pro') }} />
        <FeatureRow icon="chatbox-ellipses-outline" title={t('nutrition.text')} description={t('nutrition.textDesc')} badge={{ kind: 'pro', label: t('nutrition.pro') }} />
        <FeatureRow icon="stats-chart-outline" title={t('trend.title')} description={t('trend.rowDesc')} onPress={() => router.push('/nutrition-trend')} />
        {!wellbeingMode ? <FeatureRow icon="calculator-outline" title={t('nutrition.calculator')} description={t('nutrition.calculatorDesc')} onPress={openCalculator} /> : null}
      </ListGroup>

      <SectionHeader title={t('nutrition.kitchen')} />
      <ListGroup>
        <FeatureRow icon="restaurant-outline" title={t('nutrition.kitchen')} description={t('nutrition.kitchenDesc')} badge={p(3)} />
      </ListGroup>
    </TabScreen>
  );
}
