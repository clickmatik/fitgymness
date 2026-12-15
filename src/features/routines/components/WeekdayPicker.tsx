import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/ui';
import { useHaptics } from '@/lib/haptics';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

import { hasWeekday, WEEKDAY_COUNT } from '../domain/weekdays';
import type { WeekdayMask } from '../domain/types';
import { weekdayName } from './weekdayLabels';

/** Seven day toggles (Monday first). Multi-select; nothing selected = not planned. */
export function WeekdayPicker({ value, onToggle }: { value: WeekdayMask; onToggle: (index: number) => void }) {
  const { t, i18n } = useTranslation();
  const { colors, radii, spacing } = useTheme();
  const haptics = useHaptics();
  return (
    <View style={{ gap: spacing.sm }}>
      <AppText variant="overline" tone="secondary" accessibilityRole="header" uppercase>
        {t('weekPlan.days')}
      </AppText>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {Array.from({ length: WEEKDAY_COUNT }, (_, i) => {
          const on = hasWeekday(value, i);
          return (
            <Pressable
              key={i}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              aria-checked={on}
              accessibilityLabel={weekdayName(i, i18n.language, 'long')}
              onPress={() => {
                haptics.light();
                onToggle(i);
              }}
              style={({ pressed }) => ({
                width: touchTarget,
                height: touchTarget,
                borderRadius: radii.pill,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: on ? colors.accent : colors.surfaceElevated,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <AppText variant="bodyStrong" style={{ color: on ? colors.textOnAccent : colors.textPrimary }}>
                {weekdayName(i, i18n.language, 'narrow').toUpperCase()}
              </AppText>
            </Pressable>
          );
        })}
      </View>
      <AppText variant="caption" tone="secondary">
        {t('weekPlan.daysHint')}
      </AppText>
    </View>
  );
}
