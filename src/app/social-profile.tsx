import { router } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, SectionHeader, StackScreen } from '@/components/ui';
import { PushSettingsCard } from '@/features/notifications/components/PushSettingsCard';
import { ProfileForm, SocialGate } from '@/features/social/components/SocialParts';
import { personName } from '@/features/social/domain/social';
import { useSocialStore } from '@/features/social/state/socialStore';
import { useSocialSession } from '@/features/social/state/useSocial';
import { confirmAsync, notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';

/** Social profile and privacy: username, sharing switch, blocked people, delete what you posted. */
export default function SocialProfileScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const { configured, userId } = useSocialSession();
  const profile = useSocialStore((s) => s.profile);
  const blocked = useSocialStore((s) => s.blocked);
  const unblock = useSocialStore((s) => s.unblock);
  const muted = useSocialStore((s) => s.rivalryMuted);
  const muteRivalry = useSocialStore((s) => s.muteRivalry);
  const deleteActivity = useSocialStore((s) => s.deleteActivity);
  const deleteProfile = useSocialStore((s) => s.deleteProfile);

  const confirmThen = async (title: string, message: string, label: string, fn: () => Promise<boolean>, after?: () => void) => {
    if (!(await confirmAsync({ title, message, confirmLabel: label, cancelLabel: t('common.cancel'), destructive: true }))) return;
    if (await fn()) {
      notify(t('social.deleted'), '');
      after?.();
    } else notify(t('social.errorTitle'), t('social.actionFailed'));
  };

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.md }}>
      <SocialGate configured={configured} userId={userId}>
        <Card style={{ gap: spacing.md }}>
          <ProfileForm key={profile?.handle ?? 'new'} profile={profile} />
        </Card>
        {profile ? (
          <>
            {userId ? (
              <>
                <SectionHeader title={t('push.title')} />
                <PushSettingsCard userId={userId} />
              </>
            ) : null}
            <SectionHeader title={t('social.blockedTitle')} />
            <Card style={{ paddingVertical: blocked.length ? 0 : undefined }}>
              {blocked.length === 0 ? (
                <AppText variant="body" tone="secondary">
                  {t('social.noBlocked')}
                </AppText>
              ) : (
                blocked.map((b, i) => {
                  const name = personName(b) || '—';
                  return (
                    <View
                      key={b.userId}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: i === blocked.length - 1 ? 0 : 1, borderBottomColor: colors.border }}
                    >
                      <AppText variant="bodyStrong" style={{ flex: 1 }}>
                        {name}
                      </AppText>
                      <Button
                        size="sm"
                        variant="secondary"
                        label={t('social.unblock')}
                        accessibilityLabel={t('social.unblockA11y', { name })}
                        onPress={() => void unblock(b.userId).then((ok) => (ok ? undefined : notify(t('social.errorTitle'), t('social.actionFailed'))))}
                      />
                    </View>
                  );
                })
              )}
            </Card>
            <SectionHeader title={t('social.rivalryMutedTitle')} />
            <Card style={{ paddingVertical: muted.length ? 0 : undefined }}>
              {muted.length === 0 ? (
                <AppText variant="body" tone="secondary">
                  {t('social.noMuted')}
                </AppText>
              ) : (
                muted.map((m, i) => {
                  const name = personName(m) || '—';
                  return (
                    <View
                      key={m.userId}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: i === muted.length - 1 ? 0 : 1, borderBottomColor: colors.border }}
                    >
                      <AppText variant="bodyStrong" style={{ flex: 1 }}>
                        {name}
                      </AppText>
                      <Button
                        size="sm"
                        variant="secondary"
                        label={t('social.rivalryUnmute')}
                        accessibilityLabel={t('social.rivalryUnmuteA11y', { name })}
                        onPress={() => void muteRivalry(m.userId, false).then((ok) => (ok ? undefined : notify(t('social.errorTitle'), t('social.actionFailed'))))}
                      />
                    </View>
                  );
                })
              )}
            </Card>
            <SectionHeader title={t('social.dangerTitle')} />
            <Button
              variant="secondary"
              icon="trash-outline"
              label={t('social.deleteActivity')}
              onPress={() => void confirmThen(t('social.deleteActivityTitle'), t('social.deleteActivityBody'), t('social.deleteActivity'), deleteActivity)}
            />
            <Button
              variant="danger"
              icon="person-remove-outline"
              label={t('social.deleteProfile')}
              onPress={() => void confirmThen(t('social.deleteProfileTitle'), t('social.deleteProfileBody'), t('social.deleteProfile'), deleteProfile, () => router.back())}
            />
          </>
        ) : null}
      </SocialGate>
    </StackScreen>
  );
}
