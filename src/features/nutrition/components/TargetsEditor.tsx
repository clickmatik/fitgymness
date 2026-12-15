import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, TextField } from '@/components/ui';
import { parseDecimalInput } from '@/lib/units';
import { useTheme } from '@/theme/ThemeProvider';

import type { NutritionTargets } from '../state/nutritionGoalsStore';

const LIMITS = { kcal: [800, 6000], proteinG: [0, 500], carbsG: [0, 1000], fatG: [0, 400] } as const;
type Key = keyof typeof LIMITS;

/** Manual adjustment of saved targets. Calorie floor of 800 blocks obvious typos, not a recommendation. */
export function TargetsEditor({ targets, onSave }: { targets: NutritionTargets; onSave: (t: Record<Key, number>) => void }) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const [values, setValues] = useState<Record<Key, string>>({
    kcal: String(targets.kcal),
    proteinG: String(targets.proteinG),
    carbsG: String(targets.carbsG),
    fatG: String(targets.fatG),
  });
  const [errors, setErrors] = useState<Partial<Record<Key, boolean>>>({});
  const save = () => {
    const parsed: Partial<Record<Key, number>> = {};
    const errs: Partial<Record<Key, boolean>> = {};
    for (const k of Object.keys(LIMITS) as Key[]) {
      const v = parseDecimalInput(values[k]);
      if (v == null || v < LIMITS[k][0] || v > LIMITS[k][1]) errs[k] = true;
      else parsed[k] = Math.round(v);
    }
    setErrors(errs);
    if (Object.keys(errs).length === 0) onSave(parsed as Record<Key, number>);
  };
  const field = (k: Key, label: string) => (
    <TextField
      label={label}
      value={values[k]}
      onChangeText={(v) => setValues((s) => ({ ...s, [k]: v }))}
      keyboardType="decimal-pad"
      error={errors[k] ? t('nutrition.entry.errors.invalidNumber') : null}
    />
  );
  return (
    <Card style={{ gap: spacing.md }}>
      <AppText variant="heading" accessibilityRole="header">
        {t('nutrition.calc.currentTargets')}
      </AppText>
      <AppText variant="caption" tone="secondary">
        {targets.method === 'manual' ? t('nutrition.calc.methodManual') : t('nutrition.calc.methodAuto')} · {t('nutrition.calc.manualHint')}
      </AppText>
      {field('kcal', t('nutrition.entry.kcal'))}
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>{field('proteinG', t('nutrition.entry.protein'))}</View>
        <View style={{ flex: 1 }}>{field('carbsG', t('nutrition.entry.carbs'))}</View>
        <View style={{ flex: 1 }}>{field('fatG', t('nutrition.entry.fat'))}</View>
      </View>
      <Button label={t('nutrition.calc.saveManual')} variant="secondary" onPress={save} />
    </Card>
  );
}
