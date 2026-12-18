import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * Last 7 days, ending today. Filled dots = trained. No streak counter and no
 * "broken streak" messaging: rest days are neutral (FITGYMNESS_MASTER §5.10).
 */
export function WeekStrip({ dates }: { dates: string[] }) {
  const { i18n } = useTranslation();
  const { colors, radii } = useTheme();
  const trained = new Set(dates.map((d) => new Date(d).toDateString()));
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return d;
  });
  const fmt = new Intl.DateTimeFormat(i18n.language, { weekday: 'narrow' });
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      {days.map((d, i) => {
        const done = trained.has(d.toDateString());
        const isToday = i === 6;
        return (
          <View key={d.toDateString()} style={{ alignItems: 'center', gap: 6 }} accessible accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={d.toLocaleDateString(i18n.language)}>
            <AppText variant="caption" tone={isToday ? 'accent' : 'secondary'} style={{ fontWeight: '700' }}>
              {fmt.format(d).toUpperCase()}
            </AppText>
            <View
              style={{
                width: 30,
                height: 30,
                borderRadius: radii.pill,
                backgroundColor: done ? colors.progress : colors.surfaceElevated,
                borderWidth: isToday && !done ? 2 : 0,
                borderColor: colors.accentText,
              }}
            />
          </View>
        );
      })}
    </View>
  );
}
