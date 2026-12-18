import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Card, FeatureRow, ProgressBar, ProgressRing, Stat } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';

import { progressTowards, type TargetProgress } from '../domain/calculator';
import { coverage, macrosIncomplete, type NutrientKey, type NutrientTotals } from '../domain/nutrients';
import type { NutritionTargets } from '../state/nutritionGoalsStore';
import { formatAmount } from './format';

function MacroRow({ label, value, target, progress, color, a11y }: { label: string; value: string; target: string; progress: TargetProgress; color: string; a11y: string }) {
  const { colors, spacing, radii } = useTheme();
  const over = progress.remaining < 0;
  return (
    <View style={{ gap: spacing.xs + 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 }}>
        <View style={{ width: 8, height: 8, borderRadius: radii.pill, backgroundColor: color }} />
        <AppText variant="caption" tone="secondary" style={{ flex: 1 }} numberOfLines={1}>
          {label}
        </AppText>
        <AppText variant="caption" tabular style={{ fontWeight: '700' }}>
          {value}
          <AppText variant="caption" tone="tertiary" tabular>
            {` / ${target}`}
          </AppText>
        </AppText>
      </View>
      <ProgressBar fraction={progress.fraction} color={over ? colors.warning : color} height={6} accessibilityLabel={a11y} />
    </View>
  );
}

/** Day totals from what the user logged, against daily targets when set. */
export function DayTotalsCard({ totals, targets, onSetGoals, header }: { totals: NutrientTotals; targets: NutritionTargets | null; onSetGoals: () => void; header?: ReactNode }) {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  // Smaller ring on narrow phones so the macro labels keep their room.
  const narrow = useWindowDimensions().width < 380;
  const f = (v: number) => formatAmount(v, i18n.language, 0);
  // A total no logged food has a value for is unknown, not zero.
  const shown = (key: NutrientKey) => (coverage(totals, key) === 'none' ? '—' : f(totals[key]));
  const kcalUnit = t('nutrition.kcal');
  const notes = (
    <>
      {totals.missing.kcal > 0 ? (
        <AppText variant="caption" tone="tertiary">
          {t('nutrition.missingKcal', { count: totals.missing.kcal })}
        </AppText>
      ) : null}
      {macrosIncomplete(totals) ? (
        <AppText variant="caption" tone="tertiary">
          {t('nutrition.missingMacros')}
        </AppText>
      ) : null}
    </>
  );

  if (!targets) {
    return (
      <Card style={{ gap: spacing.lg }}>
        {header}
        <Stat label={t('nutrition.energy')} value={shown('kcal')} unit={kcalUnit} />
        <View style={{ flexDirection: 'row', gap: spacing.lg }}>
          <Stat size="sm" dotColor={colors.protein} label={t('nutrition.protein')} value={shown('proteinG')} unit="g" />
          <Stat size="sm" dotColor={colors.carbs} label={t('nutrition.carbs')} value={shown('carbsG')} unit="g" />
          <Stat size="sm" dotColor={colors.fat} label={t('nutrition.fat')} value={shown('fatG')} unit="g" />
        </View>
        {notes}
        <FeatureRow icon="calculator-outline" title={t('nutrition.calc.setGoalsCta')} onPress={onSetGoals} />
      </Card>
    );
  }

  const kcal = progressTowards(totals.kcal, targets.kcal);
  const over = kcal.remaining < 0;
  const known = coverage(totals, 'kcal') !== 'none';
  const macros = [
    { key: 'proteinG' as const, label: t('nutrition.protein'), color: colors.protein, p: progressTowards(totals.proteinG, targets.proteinG) },
    { key: 'carbsG' as const, label: t('nutrition.carbs'), color: colors.carbs, p: progressTowards(totals.carbsG, targets.carbsG) },
    { key: 'fatG' as const, label: t('nutrition.fat'), color: colors.fat, p: progressTowards(totals.fatG, targets.fatG) },
  ];
  return (
    <Card style={{ gap: spacing.lg }}>
      {header}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: narrow ? spacing.lg : spacing.xl }}>
        <ProgressRing
          fraction={kcal.fraction}
          size={narrow ? 104 : 132}
          strokeWidth={narrow ? 10 : 12}
          color={over ? colors.warning : colors.progress}
          accessibilityLabel={`${t('nutrition.energy')}: ${t('nutrition.calc.ofTarget', { value: f(totals.kcal), target: `${f(targets.kcal)} ${kcalUnit}` })}`}
        >
          <AppText variant="metric" tabular style={narrow ? { fontSize: 26, lineHeight: 28 } : { fontSize: 32, lineHeight: 34 }}>
            {known ? f(Math.abs(kcal.remaining)) : '—'}
          </AppText>
          <AppText variant="caption" tone="secondary" style={{ fontSize: 11 }}>
            {over ? t('nutrition.ring.over') : t('nutrition.ring.left')}
          </AppText>
        </ProgressRing>
        <View style={{ flex: 1, gap: spacing.md }}>
          <View>
            <AppText variant="caption" tone="secondary">
              {t('nutrition.ring.eaten')}
            </AppText>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
              <AppText variant="metricSmall" tabular>
                {shown('kcal')}
              </AppText>
              <AppText variant="caption" tone="tertiary" tabular>
                / {f(targets.kcal)}
              </AppText>
            </View>
          </View>
          {macros.map((m) => (
            <MacroRow
              key={m.key}
              label={m.label}
              value={`${shown(m.key)}`}
              target={`${f(m.p.target)} g`}
              progress={m.p}
              color={m.color}
              a11y={`${m.label}: ${t('nutrition.calc.ofTarget', { value: `${f(m.p.consumed)} g`, target: `${f(m.p.target)} g` })}`}
            />
          ))}
        </View>
      </View>
      {notes}
    </Card>
  );
}
