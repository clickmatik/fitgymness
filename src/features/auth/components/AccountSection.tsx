import { router } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, StatusBadge } from '@/components/ui';
import { SyncStatusCard } from '@/features/sync/components/SyncStatusCard';
import { confirmAsync, notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';

import { useAuthStore } from '../state/authStore';

/** Account + sync block used in Profile and Settings. */
export function AccountSection({ showDanger = false }: { showDanger?: boolean }) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const { configured, session, signOut, deleteAccount } = useAuthStore();

  if (!configured) {
    return (
      <Card style={{ gap: spacing.sm }}>
        <StatusBadge kind="notConnected" label={t('profile.guest')} />
        <AppText variant="caption" tone="secondary">
          {t('auth.notConfiguredBody')}
        </AppText>
      </Card>
    );
  }

  if (!session) {
    return (
      <Card style={{ gap: spacing.md }}>
        <StatusBadge kind="notConnected" label={t('profile.guest')} />
        <AppText variant="body" tone="secondary">
          {t('profile.accountBody')}
        </AppText>
        <Button label={t('profile.signInCta')} icon="person-add-outline" onPress={() => router.push('/auth')} />
        <SyncStatusCard canSync={false} />
      </Card>
    );
  }

  const onDelete = async () => {
    const ok = await confirmAsync({
      title: t('auth.deleteConfirmTitle'),
      message: t('auth.deleteConfirmBody'),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    const res = await deleteAccount();
    notify(res.ok ? t('auth.deleted') : t('errors.generic'), res.ok ? '' : t(res.errorKey));
  };

  return (
    <Card style={{ gap: spacing.md }}>
      <StatusBadge kind="live" label={t('auth.signedInAs', { email: session.user.email ?? '' })} />
      <SyncStatusCard canSync />
      <View style={{ gap: spacing.sm }}>
        <Button label={t('auth.signOut')} icon="log-out-outline" variant="ghost" onPress={() => void signOut()} />
        {showDanger ? <Button label={t('auth.deleteAccount')} icon="trash-outline" variant="danger" onPress={() => void onDelete()} /> : null}
      </View>
    </Card>
  );
}
