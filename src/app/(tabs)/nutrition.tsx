import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Card, FeatureRow, SectionHeader, TabScreen } from '@/components/ui';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * Nutrition hub. Phase 0: navigation shell only — no fabricated numbers.
 * Diary + calculator arrive in Phase 1, AI logging in Phase 2, Kitchen in Phase 3.
 */
export default function NutritionScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const wellbeingMode = useSettingsStore((s) => s.wellbeingMode);
  const p = (phase: number | string) => ({ kind: 'planned' as const, label: t('common.phase', { phase }) });
  return (
    <TabScreen title={t('nutrition.title')}>
      <Card style={{ gap: spacing.sm }}>
        <AppText variant="heading">{t('nutrition.diary')}</AppText>
        <AppText variant="body" tone="secondary">
          {wellbeingMode ? t('nutrition.wellbeingOn') : t('nutrition.diaryPlanned')}
        </AppText>
      </Card>

      <SectionHeader title={t('nutrition.logMethods')} />
      <View>
        <FeatureRow icon="search-outline" title={t('nutrition.search')} description={t('nutrition.searchDesc')} badge={p(1)} />
        <FeatureRow icon="barcode-outline" title={t('nutrition.barcode')} description={t('nutrition.barcodeDesc')} badge={p(2)} />
        <FeatureRow icon="camera-outline" title={t('nutrition.photo')} description={t('nutrition.photoDesc')} badge={{ kind: 'pro', label: t('nutrition.pro') }} />
        <FeatureRow icon="chatbox-ellipses-outline" title={t('nutrition.text')} description={t('nutrition.textDesc')} badge={{ kind: 'pro', label: t('nutrition.pro') }} />
        {!wellbeingMode ? <FeatureRow icon="calculator-outline" title={t('nutrition.calculator')} description={t('nutrition.calculatorDesc')} badge={p(1)} /> : null}
      </View>

      <SectionHeader title={t('nutrition.kitchen')} />
      <FeatureRow icon="restaurant-outline" title={t('nutrition.kitchen')} description={t('nutrition.kitchenDesc')} badge={p(3)} />
    </TabScreen>
  );
}
