import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card } from '@/components/ui';
import { ToggleRow } from '@/features/social/components/SocialParts';
import { notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';

import type { NotificationSettings } from '../domain/push';
import { useNotificationsStore } from '../state/notificationsStore';

/** "Avisos en el móvil" for Friends: what to be told about, plus an honest note on availability. */
export function PushSettingsCard({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const { settings, status, availability, permission, load, save, enable } = useNotificationsStore();

  useEffect(() => {
    void load(userId);
  }, [userId, load]);

  const toggle = (key: keyof NotificationSettings) => (value: boolean) =>
    void save({ [key]: value }).then((ok) => (ok ? undefined : notify(t('social.errorTitle'), t('social.actionFailed'))));

  return (
    <Card style={{ gap: spacing.sm }}>
      <AppText variant="body" tone="secondary">
        {t('push.intro')}
      </AppText>
      {status === 'error' ? (
        <AppText variant="body" tone="secondary">
          {t('push.loadFailed')}
        </AppText>
      ) : (
        <>
          <ToggleRow label={t('push.friendRequests')} description={t('push.friendRequestsDesc')} value={settings.friendRequests} onChange={toggle('friendRequests')} />
          <ToggleRow label={t('push.supports')} description={t('push.supportsDesc')} value={settings.supports} onChange={toggle('supports')} />
          <ToggleRow label={t('push.rivalry')} description={t('push.rivalryDesc')} value={settings.rivalry} onChange={toggle('rivalry')} />
        </>
      )}
      {availability === 'available' ? (
        permission === 'granted' ? (
          <AppText variant="caption" tone="secondary">
            {t('push.on')}
          </AppText>
        ) : permission === 'denied' ? (
          <AppText variant="caption" tone="secondary">
            {t('push.denied')}
          </AppText>
        ) : (
          <Button variant="secondary" icon="notifications-outline" label={t('push.enable')} onPress={() => void enable()} />
        )
      ) : (
        <AppText variant="caption" tone="secondary">
          {availability === 'expo_go' ? t('push.expoGo') : t('push.unsupported')}
        </AppText>
      )}
    </Card>
  );
}
