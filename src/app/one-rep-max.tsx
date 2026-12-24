import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Card, Icon, StackScreen, TextField } from '@/components/ui';
import { formatAmount } from '@/features/nutrition/components/format';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { E1RM_MAX_REPS } from '@/features/workouts/domain/calculations';
import { LOAD_STEP, oneRepMaxFrom, percentTable } from '@/features/workouts/domain/oneRepMax';
import { MAX_TARGET } from '@/features/workouts/domain/plates';
import { parseDecimalInput, toKg } from '@/lib/units';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

/** "Calculadora de RM": estimated one-rep max from a set, and a percentage table. */
export default function OneRepMaxScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const unit = useSettingsStore((s) => s.weightUnit);
  const [weightText, setWeightText] = useState('');
  const [repsText, setRepsText] = useState('');
  const fmt = (n: number) => `${formatAmount(n, i18n.language, 2)} ${unit}`;

  const weight = parseDecimalInput(weightText);
  const reps = /^\d+$/.test(repsText.trim()) ? Number(repsText.trim()) : null;
  const weightBad = weightText.trim() !== '' && (weight == null || weight <= 0 || weight > MAX_TARGET[unit]);
  const repsBad = repsText.trim() !== '' && (reps == null || reps < 1 || reps > E1RM_MAX_REPS);
  const oneRm = weight != null && reps != null && !weightBad && !repsBad ? oneRepMaxFrom(weight, reps) : null;

  return (
    <StackScreen>
      <AppText variant="body" tone="secondary">
        {t('oneRm.intro')}
      </AppText>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <TextField label={t('oneRm.weight', { unit })} value={weightText} onChangeText={setWeightText} keyboardType="decimal-pad" error={weightBad ? t('oneRm.weightError', { max: MAX_TARGET[unit], unit }) : undefined} />
        </View>
        <View style={{ flex: 1 }}>
          <TextField label={t('oneRm.reps')} value={repsText} onChangeText={setRepsText} keyboardType="number-pad" error={repsBad ? t('oneRm.repsError', { max: E1RM_MAX_REPS }) : undefined} />
        </View>
      </View>

      {oneRm != null ? (
        <Card style={{ gap: spacing.sm }} testID="one-rm-result" accessibilityLiveRegion="polite">
          <AppText variant="overline" tone="secondary" uppercase>
            {t('oneRm.estimate')}
          </AppText>
          <AppText variant="display">{fmt(oneRm)}</AppText>
          <AppText variant="caption" tone="tertiary">
            {t('oneRm.note')}
          </AppText>
        </Card>
      ) : null}

      {oneRm != null ? (
        <Card style={{ paddingVertical: 0 }} testID="one-rm-table">
          {percentTable(oneRm, LOAD_STEP[unit]).map((row, i, list) => (
            <Pressable
              key={row.percent}
              accessibilityRole="button"
              accessibilityLabel={t('oneRm.rowA11y', { percent: row.percent, weight: fmt(row.weight) })}
              accessibilityHint={t('oneRm.rowHint')}
              onPress={() => router.push({ pathname: '/plates', params: { kg: String(toKg(row.weight, unit)) } })}
              style={{
                minHeight: touchTarget,
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                borderBottomWidth: i === list.length - 1 ? 0 : 1,
                borderBottomColor: colors.border,
              }}
            >
              <AppText variant="bodyStrong" style={{ width: 56 }}>
                {row.percent} %
              </AppText>
              <AppText variant="body" style={{ flex: 1 }}>
                {fmt(row.weight)}
              </AppText>
              <Icon name="calculator-outline" size={18} color={colors.textTertiary} />
            </Pressable>
          ))}
        </Card>
      ) : null}
    </StackScreen>
  );
}
