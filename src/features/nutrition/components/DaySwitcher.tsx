import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, IconButton } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

import { addDays, dateFromKey, localDateKey } from '../domain/dates';

export function DaySwitcher({ date, onShift, onToday }: { date: string; onShift: (days: number) => void; onToday: () => void }) {
  const { t, i18n } = useTranslation();
  const { colors, radii, spacing } = useTheme();
  const today = localDateKey(new Date());
  const relative = date === today ? t('nutrition.today') : date === addDays(today, -1) ? t('nutrition.yesterday') : date === addDays(today, 1) ? t('nutrition.tomorrow') : null;
  const full = new Intl.DateTimeFormat(i18n.language, { weekday: 'long', day: 'numeric', month: 'long' }).format(dateFromKey(date));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, backgroundColor: colors.surface, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.border, padding: spacing.xs }}>
      <IconButton icon="chevron-back" accessibilityLabel={t('nutrition.prevDay')} onPress={() => onShift(-1)} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${relative ?? full}. ${t('nutrition.goToday')}`}
        onPress={onToday}
        style={{ flex: 1, alignItems: 'center', minHeight: touchTarget, justifyContent: 'center' }}
      >
        <AppText variant="bodyStrong" style={{ textTransform: relative ? 'none' : 'capitalize' }}>{relative ?? full}</AppText>
        {relative ? (
          <AppText variant="caption" tone="secondary" style={{ textTransform: 'capitalize' }}>
            {full}
          </AppText>
        ) : null}
      </Pressable>
      <IconButton icon="chevron-forward" accessibilityLabel={t('nutrition.nextDay')} onPress={() => onShift(1)} />
    </View>
  );
}
