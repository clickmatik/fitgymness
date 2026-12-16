import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Icon } from '@/components/ui';
import { confirmAsync } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';

import { useGoalsSync } from '../state/useGoalsSync';

/** Separate, explicit opt-in to sync calculator data (body measurements) with the account. */
export function GoalsSyncCard() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const { enabled, availability, busy, error, enable, disable } = useGoalsSync();

  const onEnable = async () => {
    const ok = await confirmAsync({
      title: t('nutrition.goalsSync.confirmTitle'),
      message: t('nutrition.goalsSync.consentText'),
      confirmLabel: t('nutrition.goalsSync.confirmAccept'),
      cancelLabel: t('common.cancel'),
    });
    if (ok) await enable();
  };
  const onDisable = async () => {
    const ok = await confirmAsync({
      title: t('nutrition.goalsSync.disableTitle'),
      message: t('nutrition.goalsSync.disableBody'),
      confirmLabel: t('nutrition.goalsSync.disableAccept'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (ok) await disable();
  };

  return (
    <Card style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Icon name={enabled ? 'cloud-done-outline' : 'phone-portrait-outline'} size={20} color={colors.accentText} />
        <AppText variant="bodyStrong" style={{ flex: 1 }} accessibilityRole="header">
          {enabled ? t('nutrition.goalsSync.onTitle') : t('nutrition.goalsSync.offTitle')}
        </AppText>
      </View>

      {enabled ? (
        <>
          <AppText variant="caption" tone="secondary">
            {t('nutrition.goalsSync.onBody')}
          </AppText>
          {availability === 'available' ? (
            <Button label={t('nutrition.goalsSync.disable')} variant="ghost" icon="cloud-offline-outline" loading={busy} onPress={() => void onDisable()} />
          ) : (
            <AppText variant="caption" tone="warning">
              {t('nutrition.goalsSync.signInToDisable')}
            </AppText>
          )}
        </>
      ) : (
        <>
          <AppText variant="caption" tone="secondary">
            {t('nutrition.goalsSync.offBody')}
          </AppText>
          {availability === 'available' ? (
            <Button label={t('nutrition.goalsSync.enable')} variant="secondary" icon="cloud-upload-outline" loading={busy} onPress={() => void onEnable()} />
          ) : availability === 'notConfigured' ? null : (
            <AppText variant="caption" tone="secondary">
              {t(`nutrition.goalsSync.unavailable.${availability}`)}
            </AppText>
          )}
        </>
      )}
      {error ? (
        <AppText variant="caption" tone="danger" accessibilityLiveRegion="assertive">
          {t('nutrition.goalsSync.error')}
        </AppText>
      ) : null}
    </Card>
  );
}
