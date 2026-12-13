import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Icon, type IconName } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';

import { useSyncStore, type SyncStatus } from '../state/syncStore';

const ICONS: Record<SyncStatus, IconName> = {
  idle: 'cloud-outline',
  syncing: 'cloud-upload-outline',
  synced: 'cloud-done-outline',
  error: 'cloud-offline-outline',
  blocked: 'pause-circle-outline',
  off: 'cloud-offline-outline',
};

/** Honest sync status: what is uploaded, what is pending and why. */
export function SyncStatusCard({ canSync }: { canSync: boolean }) {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const { status, reasonKey, pendingCount, lastSyncedAt, syncNow } = useSyncStore();
  const tone = status === 'synced' ? colors.accentText : status === 'error' ? colors.danger : colors.textSecondary;
  return (
    <View style={{ gap: spacing.sm }} accessibilityLiveRegion="polite">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Icon name={ICONS[status]} color={tone} />
        <AppText variant="bodyStrong" style={{ color: tone }}>
          {t('sync.title')}: {t(`sync.status.${status}`)}
        </AppText>
      </View>
      {reasonKey ? (
        <AppText variant="caption" tone="secondary">
          {t(reasonKey)}
        </AppText>
      ) : null}
      {pendingCount > 0 ? (
        <AppText variant="caption" tone="secondary">
          {t('sync.pending', { count: pendingCount })}
        </AppText>
      ) : null}
      {lastSyncedAt ? (
        <AppText variant="caption" tone="secondary">
          {t('sync.lastSynced', { time: new Date(lastSyncedAt).toLocaleString(i18n.language) })}
        </AppText>
      ) : null}
      {canSync ? <Button label={t('sync.syncNow')} icon="refresh" variant="secondary" loading={status === 'syncing'} onPress={() => void syncNow()} /> : null}
    </View>
  );
}
