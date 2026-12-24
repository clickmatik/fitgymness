import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Card, Chip, StackScreen, TextField } from '@/components/ui';
import { formatAmount } from '@/features/nutrition/components/format';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { BARS, groupPlates, MAX_TARGET, PLATES, platesFor } from '@/features/workouts/domain/plates';
import { usePlatesStore } from '@/features/workouts/state/platesStore';
import { fromKg, parseDecimalInput } from '@/lib/units';
import { useTheme } from '@/theme/ThemeProvider';

/** "Calculadora de discos": which plates to put on each side of the bar. */
export default function PlatesScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  const params = useLocalSearchParams<{ kg?: string }>();
  const unit = useSettingsStore((s) => s.weightUnit);
  const bar = usePlatesStore((s) => s.bar[unit]);
  const available = usePlatesStore((s) => s.available[unit]);
  const setBar = usePlatesStore((s) => s.setBar);
  const togglePlate = usePlatesStore((s) => s.togglePlate);
  const initialKg = Number(params.kg);
  const [text, setText] = useState(Number.isFinite(initialKg) && initialKg > 0 ? formatAmount(fromKg(initialKg, unit), i18n.language, 2) : '');
  const fmt = (n: number) => `${formatAmount(n, i18n.language, 2)} ${unit}`;

  const target = parseDecimalInput(text);
  const invalid = text.trim() !== '' && (target == null || target <= 0 || target > MAX_TARGET[unit]);
  const result = target != null && !invalid ? platesFor(target, bar, available) : null;
  const maxPlate = Math.max(...PLATES[unit]);

  return (
    <StackScreen>
      <AppText variant="body" tone="secondary">
        {t('plates.intro')}
      </AppText>
      <TextField
        label={t('plates.target', { unit })}
        value={text}
        onChangeText={setText}
        keyboardType="decimal-pad"
        error={invalid ? t('plates.invalid', { max: MAX_TARGET[unit], unit }) : undefined}
      />

      {result ? (
        <Card style={{ gap: spacing.md }} testID="plates-result" accessibilityLiveRegion="polite">
          {result.belowBar ? (
            <AppText variant="bodyStrong">{t('plates.belowBar', { bar: fmt(bar) })}</AppText>
          ) : result.perSide.length === 0 ? (
            <AppText variant="bodyStrong">{t('plates.barOnly')}</AppText>
          ) : (
            <>
              <AppText variant="overline" tone="secondary" uppercase>
                {t('plates.perSide')}
              </AppText>
              <View
                style={{ flexDirection: 'row', alignItems: 'center', minHeight: 96 }}
                accessible
                accessibilityRole="image"
                accessibilityLabel={groupPlates(result.perSide).map((g) => t('plates.groupA11y', { count: g.count, plate: fmt(g.plate) })).join(', ')}
              >
                {/* Bar centre on the left, then the collar, plates (heaviest inside) and the sleeve end. */}
                <View style={{ flex: 1, height: 10, backgroundColor: colors.textTertiary, borderRadius: radii.sm }} />
                <View style={{ width: 6, height: 28, backgroundColor: colors.textTertiary, borderRadius: radii.sm, marginRight: 2 }} />
                {result.perSide.map((p, i) => (
                  <View
                    key={i}
                    style={{
                      width: 14,
                      height: Math.max(26, Math.round((p / maxPlate) * 96)),
                      marginRight: 2,
                      borderRadius: radii.sm,
                      backgroundColor: p >= maxPlate * 0.4 ? colors.progress : colors.surfaceHighlight,
                      borderWidth: 1,
                      borderColor: colors.border,
                    }}
                  />
                ))}
                <View style={{ width: 28, height: 10, backgroundColor: colors.textTertiary, borderRadius: radii.sm }} />
              </View>
              {groupPlates(result.perSide).map((g) => (
                <AppText key={g.plate} variant="body">
                  {t('plates.group', { count: g.count, plate: fmt(g.plate) })}
                </AppText>
              ))}
            </>
          )}
          {!result.belowBar ? (
            <AppText variant="body" tone="secondary">
              {t('plates.loaded', { loaded: fmt(result.loaded), bar: fmt(bar) })}
            </AppText>
          ) : null}
          {!result.belowBar && result.missing > 0 ? (
            <AppText variant="body" tone="secondary">
              {t('plates.missing', { missing: fmt(result.missing) })}
            </AppText>
          ) : null}
        </Card>
      ) : null}

      <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
        <AppText variant="overline" tone="secondary" uppercase>
          {t('plates.bar')}
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {BARS[unit].map((b) => (
            <Chip key={b} label={b === 0 ? t('plates.noBar') : fmt(b)} selected={bar === b} onPress={() => setBar(unit, b)} />
          ))}
        </View>
      </View>
      <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
        <AppText variant="overline" tone="secondary" uppercase>
          {t('plates.available')}
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {PLATES[unit].map((p) => (
            <Chip key={p} label={fmt(p)} selected={available.includes(p)} accessibilityLabel={t('plates.plateA11y', { plate: fmt(p) })} onPress={() => togglePlate(unit, p)} />
          ))}
        </View>
        <AppText variant="caption" tone="tertiary">
          {t('plates.note')}
        </AppText>
      </View>
    </StackScreen>
  );
}
