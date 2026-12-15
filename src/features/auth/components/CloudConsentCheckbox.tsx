import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Icon } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

/** Required consent to store training/profile data in the cloud (health-adjacent data, GDPR). */
export function CloudConsentCheckbox({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  const { t } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      aria-checked={checked}
      accessibilityLabel={t('auth.consent')}
      onPress={() => onChange(!checked)}
      style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start', minHeight: touchTarget }}
    >
      <View
        style={{
          width: 24,
          height: 24,
          marginTop: 2,
          borderRadius: radii.sm,
          borderWidth: 2,
          borderColor: checked ? colors.accent : colors.textSecondary,
          backgroundColor: checked ? colors.accent : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {checked ? <Icon name="checkmark" size={16} color={colors.textOnAccent} /> : null}
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <AppText variant="body">{t('auth.consent')}</AppText>
        <AppText variant="caption" tone="secondary">
          {t('auth.consentDraftNote')} {t('auth.guestDataNote')}
        </AppText>
      </View>
    </Pressable>
  );
}
