import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Icon, StackScreen, StatusBadge, TextField } from '@/components/ui';
import { normalizeEmail, validateEmail, validatePassword } from '@/features/auth/domain/validation';
import { useAuthStore } from '@/features/auth/state/authStore';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { recordCloudConsent, useSyncStore } from '@/features/sync/state/syncStore';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

/** Email + password sign-in / sign-up (Supabase Auth). Google/Apple shown as planned, never faked. */
export default function AuthScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  const configured = useAuthStore((s) => s.configured);
  const signIn = useAuthStore((s) => s.signIn);
  const signUp = useAuthStore((s) => s.signUp);
  const setCloudConsent = useProfileStore((s) => s.setCloudConsent);
  const hadConsent = useProfileStore((s) => !!s.cloudConsentAt);
  const syncNow = useSyncStore((s) => s.syncNow);

  const [mode, setMode] = useState<'signIn' | 'signUp'>('signUp');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(hadConsent);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmSentTo, setConfirmSentTo] = useState<string | null>(null);

  const emailError = submitted ? validateEmail(email) : null;
  const passwordError = submitted && mode === 'signUp' ? validatePassword(password) : null;

  const submit = async () => {
    setSubmitted(true);
    setFormError(null);
    if (validateEmail(email) || (mode === 'signUp' && validatePassword(password)) || password.length === 0) return;
    if (!consent) return setFormError(t('auth.consentRequired'));
    setLoading(true);
    const result = mode === 'signUp' ? await signUp(email, password) : await signIn(email, password);
    setLoading(false);
    if (!result.ok) return setFormError(t(result.errorKey));
    setCloudConsent(true);
    if (result.needsEmailConfirmation) {
      setConfirmSentTo(normalizeEmail(email));
      setMode('signIn');
      setPassword('');
      return;
    }
    await recordCloudConsent().catch(() => undefined);
    void syncNow();
    router.back();
  };

  if (!configured) {
    return (
      <StackScreen>
        <Card style={{ gap: spacing.md }}>
          <StatusBadge kind="notConnected" label={t('common.notConnected')} />
          <AppText variant="heading">{t('auth.notConfiguredTitle')}</AppText>
          <AppText variant="body" tone="secondary">
            {t('auth.notConfiguredBody')}
          </AppText>
        </Card>
      </StackScreen>
    );
  }

  return (
    <StackScreen>
      <AppText variant="title" accessibilityRole="header" style={{ marginBottom: spacing.lg }}>
        {mode === 'signUp' ? t('auth.signUpTitle') : t('auth.signInTitle')}
      </AppText>

      {confirmSentTo ? (
        <Card style={{ gap: spacing.sm, marginBottom: spacing.lg }} accessibilityLiveRegion="polite">
          <AppText variant="bodyStrong">{t('auth.checkEmailTitle')}</AppText>
          <AppText variant="body" tone="secondary">
            {t('auth.checkEmailBody', { email: confirmSentTo })}
          </AppText>
        </Card>
      ) : null}

      <View style={{ gap: spacing.lg }}>
        <TextField
          label={t('auth.email')}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          error={emailError ? t(`auth.errors.${emailError}`) : null}
        />
        <TextField
          label={t('auth.password')}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete={mode === 'signUp' ? 'new-password' : 'current-password'}
          textContentType={mode === 'signUp' ? 'newPassword' : 'password'}
          hint={mode === 'signUp' ? t('auth.passwordHint') : undefined}
          error={passwordError ? t(`auth.errors.${passwordError}`) : null}
        />

        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: consent }}
          accessibilityLabel={t('auth.consent')}
          onPress={() => setConsent(!consent)}
          style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start', minHeight: touchTarget }}
        >
          <View
            style={{
              width: 24,
              height: 24,
              marginTop: 2,
              borderRadius: radii.sm,
              borderWidth: 2,
              borderColor: consent ? colors.accent : colors.textSecondary,
              backgroundColor: consent ? colors.accent : 'transparent',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {consent ? <Icon name="checkmark" size={16} color={colors.textOnAccent} /> : null}
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <AppText variant="body">{t('auth.consent')}</AppText>
            <AppText variant="caption" tone="secondary">
              {t('auth.consentDraftNote')} {t('auth.guestDataNote')}
            </AppText>
          </View>
        </Pressable>

        {formError ? (
          <AppText variant="body" tone="danger" accessibilityLiveRegion="assertive">
            {formError}
          </AppText>
        ) : null}

        <Button label={mode === 'signUp' ? t('auth.signUp') : t('auth.signIn')} size="lg" loading={loading} onPress={() => void submit()} />
        <Button
          label={mode === 'signUp' ? t('auth.switchToSignIn') : t('auth.switchToSignUp')}
          variant="ghost"
          onPress={() => {
            setMode(mode === 'signUp' ? 'signIn' : 'signUp');
            setSubmitted(false);
            setFormError(null);
          }}
        />

        <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
          <Button label={t('auth.google')} icon="logo-google" variant="secondary" disabled />
          <Button label={t('auth.apple')} icon="logo-apple" variant="secondary" disabled />
          <AppText variant="caption" tone="secondary" align="center">
            {t('auth.socialPending')}
          </AppText>
        </View>
      </View>
    </StackScreen>
  );
}
