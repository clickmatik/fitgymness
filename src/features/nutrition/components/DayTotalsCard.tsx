import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Card, Stat } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';

import type { NutrientTotals } from '../domain/nutrients';
import { formatAmount } from './format';

/** Day totals from what the user logged. No goals yet (calculator is a later slice). */
export function DayTotalsCard({ totals }: { totals: NutrientTotals }) {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const f = (v: number) => formatAmount(v, i18n.language, 0);
  return (
    <Card style={{ gap: spacing.md }}>
      <Stat label={t('nutrition.energy')} value={f(totals.kcal)} unit={t('nutrition.kcal')} />
      <View style={{ flexDirection: 'row', gap: spacing.lg }}>
        <Stat label={t('nutrition.protein')} value={f(totals.proteinG)} unit="g" />
        <Stat label={t('nutrition.carbs')} value={f(totals.carbsG)} unit="g" />
        <Stat label={t('nutrition.fat')} value={f(totals.fatG)} unit="g" />
      </View>
      {totals.missing.kcal > 0 ? (
        <AppText variant="caption" tone="secondary">
          {t('nutrition.missingKcal', { count: totals.missing.kcal })}
        </AppText>
      ) : null}
    </Card>
  );
}
