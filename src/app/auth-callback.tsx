import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, StackScreen } from '@/components/ui';
import { useAuthStore } from '@/features/auth/state/authStore';
import { useFinishSignIn } from '@/features/auth/state/useFinishSignIn';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * Opened by the link in the sign-up confirmation email (fitgymness://auth-callback,
 * or exp://…/--/auth-callback in Expo Go). Signs the user in with the tokens the link carries.
 */
export default function AuthCallbackScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const url = Linking.useLinkingURL();
  const completeFromLink = useAuthStore((s) => s.completeFromLink);
  const finish = useFinishSignIn();
  const [message, setMessage] = useState<string | null>(null);
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current || url == null) return;
    handled.current = true;
    void (async () => {
      const result = await completeFromLink(url);
      if (result == null) return setMessage(t('auth.linkNothing'));
      if (!result.ok) return setMessage(t(result.errorKey));
      setMessage(t('auth.linkDone'));
      await finish({ dismissAll: true });
    })();
  }, [url, completeFromLink, finish, t]);

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
      <Card style={{ gap: spacing.md }}>
        {message == null ? <ActivityIndicator color={colors.accentText} accessibilityLabel={t('auth.linkSigningIn')} /> : null}
        <AppText variant="body" accessibilityLiveRegion="polite">
          {message ?? t('auth.linkSigningIn')}
        </AppText>
      </Card>
      {message != null && message !== t('auth.linkDone') ? (
        <Button label={t('auth.signIn')} size="lg" onPress={() => router.replace({ pathname: '/auth', params: { mode: 'signIn' } })} />
      ) : null}
    </StackScreen>
  );
}
