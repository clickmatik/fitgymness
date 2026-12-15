import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Icon } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

import { ACTIVITY_LEVELS, type ActivityLevel } from '../domain/calculator';

export function ActivityPicker({ value, onChange }: { value: ActivityLevel | null; onChange: (v: ActivityLevel) => void }) {
  const { t } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('nutrition.calc.activity')} style={{ gap: spacing.xs }}>
      {ACTIVITY_LEVELS.map((a) => {
        const selected = a === value;
        return (
          <Pressable
            key={a}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={`${t(`nutrition.calc.activityLevel.${a}`)}: ${t(`nutrition.calc.activityDesc.${a}`)}`}
            onPress={() => onChange(a)}
            style={{
              minHeight: touchTarget,
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
              padding: spacing.sm,
              borderRadius: radii.md,
              backgroundColor: selected ? colors.accentMuted : 'transparent',
            }}
          >
            <Icon name={selected ? 'radio-button-on' : 'radio-button-off'} size={20} color={selected ? colors.accentText : colors.textSecondary} />
            <View style={{ flex: 1 }}>
              <AppText variant="bodyStrong">{t(`nutrition.calc.activityLevel.${a}`)}</AppText>
              <AppText variant="caption" tone="secondary">
                {t(`nutrition.calc.activityDesc.${a}`)}
              </AppText>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
