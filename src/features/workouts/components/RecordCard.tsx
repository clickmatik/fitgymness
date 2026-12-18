import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Card, Icon } from '@/components/ui';
import { formatDuration } from '@/lib/time';
import { formatWeight, type WeightUnit } from '@/lib/units';
import { useTheme } from '@/theme/ThemeProvider';

import type { PersonalRecord } from '../domain/calculations';

/** How a record's values read for its type (weights in the user's unit, times as m:ss, reps as reps). */
export function useRecordFormat(unit: WeightUnit) {
  const { t, i18n } = useTranslation();
  return (record: Pick<PersonalRecord, 'type' | 'weightKg'>) => {
    const isWeight = record.type === 'max_weight' || record.type === 'estimated_1rm';
    const value = (v: number) => (isWeight ? `${formatWeight(v, unit, i18n.language)} ${unit}` : record.type === 'max_duration' ? formatDuration(v) : t('records.reps', { count: v }));
    const delta = (d: number) => (isWeight ? `+${formatWeight(d, unit, i18n.language)} ${unit}` : record.type === 'max_duration' ? `+${d} s` : `+${t('records.reps', { count: d })}`);
    const label =
      record.type === 'reps_at_weight'
        ? t('summary.recordTypes.reps_at_weight', { weight: `${formatWeight(record.weightKg ?? 0, unit, i18n.language)} ${unit}` })
        : t(`summary.recordTypes.${record.type}`);
    return { value, delta, label };
  };
}

/** One personal record: exercise, type, new value, improvement and previous value; optional date and link. */
export function RecordCard({ record, unit, name, date, onPress }: { record: PersonalRecord; unit: WeightUnit; name: string; date?: string; onPress?: () => void }) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const format = useRecordFormat(unit)(record);
  const previously = record.firstTime ? t('summary.firstMark') : t('summary.previously', { value: format.value(record.previousValue) });
  const deltaText = record.firstTime ? t('summary.firstMarkBadge') : format.delta(record.delta);
  const a11y = [name, format.label, format.value(record.newValue), deltaText, previously, date].filter(Boolean).join('. ');
  const body = (
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <Icon name="trophy" color={colors.accentText} size={26} />
      <View style={{ flex: 1 }}>
        <AppText variant="bodyStrong">{name}</AppText>
        <AppText variant="caption" tone="secondary">
          {format.label} · {previously}
        </AppText>
        {date ? (
          <AppText variant="caption" tone="secondary">
            {date}
          </AppText>
        ) : null}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <AppText variant="heading" tabular>
          {format.value(record.newValue)}
        </AppText>
        <AppText variant="caption" tone="accent" tabular style={{ fontWeight: '800' }}>
          {deltaText}
        </AppText>
      </View>
    </Card>
  );
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={a11y}>
        {body}
      </View>
    );
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      {body}
    </Pressable>
  );
}
