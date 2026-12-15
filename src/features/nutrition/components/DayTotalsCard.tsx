import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Card, FeatureRow, Stat } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';

import { progressTowards, type TargetProgress } from '../domain/calculator';
import type { NutrientTotals } from '../domain/nutrients';
import type { NutritionTargets } from '../state/nutritionGoalsStore';
import { formatAmount } from './format';

function Bar({ progress, label }: { progress: TargetProgress; label: string }) {
  const { colors, radii } = useTheme();
  const over = progress.remaining < 0;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress.fraction * 100)}
      style={{ height: 8, borderRadius: radii.pill, backgroundColor: colors.surfaceElevated, overflow: 'hidden' }}
    >
      <View style={{ width: `${progress.fraction * 100}%`, height: '100%', backgroundColor: over ? colors.warning : colors.accent }} />
    </View>
  );
}

/** Day totals from what the user logged, against daily targets when set. */
export function DayTotalsCard({ totals, targets, onSetGoals }: { totals: NutrientTotals; targets: NutritionTargets | null; onSetGoals: () => void }) {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const f = (v: number) => formatAmount(v, i18n.language, 0);
  const kcalUnit = t('nutrition.kcal');

  if (!targets) {
    return (
      <Card style={{ gap: spacing.md }}>
        <Stat label={t('nutrition.energy')} value={f(totals.kcal)} unit={kcalUnit} />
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
        <FeatureRow icon="calculator-outline" title={t('nutrition.calc.setGoalsCta')} onPress={onSetGoals} />
      </Card>
    );
  }

  const kcal = progressTowards(totals.kcal, targets.kcal);
  const left = kcal.remaining >= 0 ? t('nutrition.calc.remaining', { value: `${f(kcal.remaining)} ${kcalUnit}` }) : t('nutrition.calc.over', { value: `${f(-kcal.remaining)} ${kcalUnit}` });
  const macros = [
    { label: t('nutrition.protein'), p: progressTowards(totals.proteinG, targets.proteinG) },
    { label: t('nutrition.carbs'), p: progressTowards(totals.carbsG, targets.carbsG) },
    { label: t('nutrition.fat'), p: progressTowards(totals.fatG, targets.fatG) },
  ];
  return (
    <Card style={{ gap: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <Stat label={t('nutrition.energy')} value={f(totals.kcal)} unit={`/ ${f(targets.kcal)} ${kcalUnit}`} />
        <AppText variant="caption" tone="secondary" tabular>
          {left}
        </AppText>
      </View>
      <Bar progress={kcal} label={`${t('nutrition.energy')}: ${t('nutrition.calc.ofTarget', { value: f(totals.kcal), target: `${f(targets.kcal)} ${kcalUnit}` })}`} />
      <View style={{ flexDirection: 'row', gap: spacing.lg }}>
        {macros.map((m) => (
          <View key={m.label} style={{ flex: 1, gap: spacing.xs }}>
            <Stat label={m.label} value={f(m.p.consumed)} unit={`/ ${f(m.p.target)} g`} />
            <Bar progress={m.p} label={`${m.label}: ${t('nutrition.calc.ofTarget', { value: `${f(m.p.consumed)} g`, target: `${f(m.p.target)} g` })}`} />
          </View>
        ))}
      </View>
      {totals.missing.kcal > 0 ? (
        <AppText variant="caption" tone="secondary">
          {t('nutrition.missingKcal', { count: totals.missing.kcal })}
        </AppText>
      ) : null}
    </Card>
  );
}
