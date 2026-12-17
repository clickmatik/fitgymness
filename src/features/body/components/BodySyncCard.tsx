import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Icon } from '@/components/ui';
import { confirmAsync } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';

import { useBodySync } from '../state/useBodySync';

/** Separate, explicit opt-in to sync the body log with the account. Off by default. */
export function BodySyncCard() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const { enabled, availability, busy, error, enable, disable } = useBodySync();

  const onEnable = async () => {
    const ok = await confirmAsync({
      title: t('body.sync.confirmTitle'),
      message: t('body.sync.consentText'),
      confirmLabel: t('body.sync.confirmAccept'),
      cancelLabel: t('common.cancel'),
    });
    if (ok) await enable();
  };
  const onDisable = async () => {
    const ok = await confirmAsync({
      title: t('body.sync.disableTitle'),
      message: t('body.sync.disableBody'),
      confirmLabel: t('body.sync.disableAccept'),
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
          {enabled ? t('body.sync.onTitle') : t('body.sync.offTitle')}
        </AppText>
      </View>
      <AppText variant="caption" tone="secondary">
        {enabled ? t('body.sync.onBody') : t('body.sync.offBody')}
      </AppText>
      {enabled ? (
        availability === 'available' ? (
          <Button label={t('body.sync.disable')} variant="ghost" icon="cloud-offline-outline" loading={busy} onPress={() => void onDisable()} />
        ) : (
          <AppText variant="caption" tone="warning">
            {t('body.sync.signInToDisable')}
          </AppText>
        )
      ) : availability === 'available' ? (
        <Button label={t('body.sync.enable')} variant="secondary" icon="cloud-upload-outline" loading={busy} onPress={() => void onEnable()} />
      ) : availability === 'notConfigured' ? null : (
        <AppText variant="caption" tone="secondary">
          {t(`body.sync.unavailable.${availability}`)}
        </AppText>
      )}
      {error ? (
        <AppText variant="caption" tone="danger" accessibilityLiveRegion="assertive">
          {t('body.sync.error')}
        </AppText>
      ) : null}
    </Card>
  );
}
