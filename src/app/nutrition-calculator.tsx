import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, SegmentedControl, Stat, StackScreen, TextField } from '@/components/ui';
import { ActivityPicker } from '@/features/nutrition/components/ActivityPicker';
import { formatAmount } from '@/features/nutrition/components/format';
import { ScreeningCard } from '@/features/nutrition/components/ScreeningCard';
import { GoalsSyncCard } from '@/features/nutrition/components/GoalsSyncCard';
import { TargetsEditor } from '@/features/nutrition/components/TargetsEditor';
import {
  ACTIVITY_FACTORS,
  calculateTargets,
  KCAL_FLOOR,
  PROTEIN_G_PER_KG,
  validateCalculatorInput,
  type BiologicalSex,
  type GoalPace,
  type WeightGoal,
} from '@/features/nutrition/domain/calculator';
import { useNutritionGoalsStore } from '@/features/nutrition/state/nutritionGoalsStore';
import { ageOn } from '@/features/onboarding/domain/profile';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { confirmAsync } from '@/lib/dialogs';
import { formatWeightInput, parseDecimalInput, toKg } from '@/lib/units';
import { useTheme } from '@/theme/ThemeProvider';

export default function NutritionCalculatorScreen() {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const unit = useSettingsStore((s) => s.weightUnit);
  const wellbeingMode = useSettingsStore((s) => s.wellbeingMode);
  const setWellbeingMode = useSettingsStore((s) => s.setWellbeingMode);
  const birthDate = useProfileStore((s) => s.birthDate);
  const { inputs, screening, targets, setInputs, setScreening, setTargets, clearAll } = useNutritionGoalsStore();

  const [heightText, setHeightText] = useState(inputs.heightCm != null ? String(inputs.heightCm) : '');
  const [weightText, setWeightText] = useState(inputs.weightKg != null ? formatWeightInput(inputs.weightKg, unit, i18n.language) : '');
  const [saved, setSaved] = useState(false);

  const age = birthDate ? ageOn(birthDate, new Date()) : null;
  const n = (v: number, d = 0) => formatAmount(v, i18n.language, d);

  if (wellbeingMode) {
    return (
      <StackScreen>
        <AppText variant="body" tone="secondary">
          {t('nutrition.wellbeingOn')}
        </AppText>
      </StackScreen>
    );
  }

  if (screening == null) {
    return (
      <StackScreen>
        <View style={{ gap: spacing.lg }}>
          <AppText variant="body" tone="secondary">
            {t('nutrition.calc.intro')}
          </AppText>
          <ScreeningCard onDone={(out) => setScreening(out ? 'referred' : 'clear')} />
          <AppText variant="caption" tone="secondary">
            {t('nutrition.calc.disclaimer')}
          </AppText>
        </View>
      </StackScreen>
    );
  }

  if (screening === 'referred') {
    return (
      <StackScreen>
        <Card style={{ gap: spacing.md }}>
          <AppText variant="heading" accessibilityRole="header">
            {t('nutrition.calc.referredTitle')}
          </AppText>
          <AppText variant="body">{t('nutrition.calc.referredBody')}</AppText>
          <AppText variant="body" tone="secondary">
            {t('nutrition.calc.wellbeingSuggest')}
          </AppText>
          <Button label={t('nutrition.calc.enableWellbeing')} variant="secondary" onPress={() => setWellbeingMode(true)} />
          <Button label={t('nutrition.calc.reviewAnswers')} variant="ghost" onPress={() => setScreening(null)} />
        </Card>
      </StackScreen>
    );
  }

  const heightCm = parseDecimalInput(heightText);
  const weightIn = parseDecimalInput(weightText);
  const weightKg = weightIn == null ? null : Math.round(toKg(weightIn, unit) * 10) / 10;
  const complete = inputs.sex != null && inputs.activity != null && heightCm != null && weightKg != null && age != null;
  const input = complete
    ? { sex: inputs.sex as BiologicalSex, age: age as number, heightCm: heightCm as number, weightKg: weightKg as number, activity: inputs.activity!, goal: inputs.goal, pace: inputs.pace }
    : null;
  const invalid = input ? validateCalculatorInput(input) : [];
  const result = input && invalid.length === 0 ? calculateTargets(input) : null;
  const errorFor = (k: 'heightCm' | 'weightKg') => (invalid.includes(k) ? t(`nutrition.calc.errors.${k}`) : null);

  const onUse = () => {
    if (!result) return;
    setInputs({ heightCm, weightKg });
    setTargets({ kcal: result.kcal, proteinG: result.proteinG, carbsG: result.carbsG, fatG: result.fatG, method: result.method });
    setSaved(true);
  };

  const onClear = async () => {
    const ok = await confirmAsync({
      title: t('nutrition.calc.clearConfirmTitle'),
      message: t('nutrition.calc.clearConfirmBody'),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    clearAll();
    setHeightText('');
    setWeightText('');
    setSaved(false);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StackScreen>
        <View style={{ gap: spacing.lg }}>
          <AppText variant="body" tone="secondary">
            {t('nutrition.calc.intro')}
          </AppText>

          <Card style={{ gap: spacing.lg }}>
            <View style={{ gap: spacing.sm }}>
              <AppText variant="caption" tone="secondary" style={{ fontWeight: '700' }}>
                {t('nutrition.calc.sex')}
              </AppText>
              <SegmentedControl<BiologicalSex | 'unset'>
                accessibilityLabel={t('nutrition.calc.sex')}
                value={inputs.sex ?? 'unset'}
                onChange={(v) => v !== 'unset' && setInputs({ sex: v })}
                segments={[
                  { value: 'male', label: t('nutrition.calc.male') },
                  { value: 'female', label: t('nutrition.calc.female') },
                ]}
              />
            </View>
            <View style={{ gap: spacing.xs }}>
              <AppText variant="caption" tone="secondary" style={{ fontWeight: '700' }}>
                {t('nutrition.calc.age')}
              </AppText>
              <AppText variant="body" tone={age == null ? 'danger' : 'primary'}>
                {age == null ? t('nutrition.calc.ageMissing') : t('nutrition.calc.ageFromProfile', { age })}
              </AppText>
            </View>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <TextField
                  label={t('nutrition.calc.height')}
                  value={heightText}
                  onChangeText={(v) => {
                    setHeightText(v);
                    setSaved(false);
                  }}
                  onBlur={() => heightCm != null && setInputs({ heightCm })}
                  keyboardType="decimal-pad"
                  error={errorFor('heightCm')}
                />
              </View>
              <View style={{ flex: 1 }}>
                <TextField
                  label={t('nutrition.calc.weight', { unit })}
                  value={weightText}
                  onChangeText={(v) => {
                    setWeightText(v);
                    setSaved(false);
                  }}
                  onBlur={() => weightKg != null && setInputs({ weightKg })}
                  keyboardType="decimal-pad"
                  error={errorFor('weightKg')}
                />
              </View>
            </View>
            <View style={{ gap: spacing.sm }}>
              <AppText variant="caption" tone="secondary" style={{ fontWeight: '700' }}>
                {t('nutrition.calc.activity')}
              </AppText>
              <ActivityPicker value={inputs.activity} onChange={(activity) => setInputs({ activity })} />
            </View>
            <View style={{ gap: spacing.sm }}>
              <AppText variant="caption" tone="secondary" style={{ fontWeight: '700' }}>
                {t('nutrition.calc.goal')}
              </AppText>
              <SegmentedControl<WeightGoal>
                accessibilityLabel={t('nutrition.calc.goal')}
                value={inputs.goal}
                onChange={(goal) => setInputs({ goal })}
                segments={(['lose', 'maintain', 'gain'] as const).map((g) => ({ value: g, label: t(`nutrition.calc.goals.${g}`) }))}
              />
            </View>
            {inputs.goal !== 'maintain' ? (
              <View style={{ gap: spacing.sm }}>
                <AppText variant="caption" tone="secondary" style={{ fontWeight: '700' }}>
                  {t('nutrition.calc.pace')}
                </AppText>
                <SegmentedControl<GoalPace>
                  accessibilityLabel={t('nutrition.calc.pace')}
                  value={inputs.pace}
                  onChange={(pace) => setInputs({ pace })}
                  segments={(['gentle', 'moderate'] as const).map((p) => ({ value: p, label: t(`nutrition.calc.paces.${p}`) }))}
                />
                <AppText variant="caption" tone="secondary">
                  {t(`nutrition.calc.paceHint.${inputs.goal}`)}
                </AppText>
              </View>
            ) : null}
          </Card>

          {result && input ? (
            <Card style={{ gap: spacing.md }} accessibilityLiveRegion="polite">
              <AppText variant="heading" accessibilityRole="header">
                {t('nutrition.calc.resultTitle')}
              </AppText>
              <View style={{ flexDirection: 'row', gap: spacing.lg }}>
                <Stat label={t('nutrition.calc.bmr')} value={n(result.bmr)} unit={t('nutrition.kcal')} />
                <Stat label={t('nutrition.calc.tdee')} value={n(result.tdee)} unit={t('nutrition.kcal')} />
              </View>
              <Stat label={t('nutrition.calc.target')} value={n(result.kcal)} unit={t('nutrition.kcal')} />
              <View style={{ flexDirection: 'row', gap: spacing.lg }}>
                <Stat label={t('nutrition.protein')} value={n(result.proteinG)} unit="g" />
                <Stat label={t('nutrition.carbs')} value={n(result.carbsG)} unit="g" />
                <Stat label={t('nutrition.fat')} value={n(result.fatG)} unit="g" />
              </View>
              {result.notes.map((note) => (
                <AppText key={note} variant="caption" tone="warning">
                  {t(`nutrition.calc.notes.${note}`, { floor: KCAL_FLOOR[input.sex] })}
                </AppText>
              ))}
              <AppText variant="caption" tone="secondary">
                {t('nutrition.calc.method', {
                  factor: n(ACTIVITY_FACTORS[input.activity], 3),
                  protein: n(PROTEIN_G_PER_KG[result.notes.includes('deficitBlockedLowBmi') ? 'maintain' : input.goal], 1),
                })}
              </AppText>
              <Button label={saved ? t('nutrition.calc.targetsSaved') : t('nutrition.calc.useTargets')} icon={saved ? 'checkmark' : undefined} onPress={onUse} disabled={saved} />
            </Card>
          ) : null}

          {targets ? <TargetsEditor key={targets.setAt} targets={targets} onSave={(v) => setTargets({ ...v, method: 'manual' })} /> : null}

          <GoalsSyncCard />
          <AppText variant="caption" tone="secondary">
            {t('nutrition.calc.disclaimer')}
          </AppText>
          <Button label={t('nutrition.calc.reviewAnswers')} variant="ghost" onPress={() => setScreening(null)} />
          {targets || inputs.sex || inputs.heightCm ? <Button label={t('nutrition.calc.clearData')} variant="danger" icon="trash-outline" onPress={() => void onClear()} /> : null}
        </View>
      </StackScreen>
    </KeyboardAvoidingView>
  );
}
