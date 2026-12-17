import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Icon } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

/** "Descontar lo que hay en la despensa" checkbox with its explanation. */
export function PantryToggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: value }}
        aria-checked={value}
        accessibilityLabel={t('shopping.pantryUse')}
        onPress={() => onChange(!value)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget }}
      >
        <Icon name={value ? 'checkbox' : 'square-outline'} size={24} color={value ? colors.accentText : colors.textSecondary} />
        <AppText variant="bodyStrong" style={{ flex: 1 }}>
          {t('shopping.pantryUse')}
        </AppText>
      </Pressable>
      <AppText variant="caption" tone="secondary">
        {t('shopping.pantryNote')}
      </AppText>
    </View>
  );
}
