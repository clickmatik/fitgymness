import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, StackScreen, StatusBadge, TextField } from '@/components/ui';
import { CloudConsentCheckbox } from '@/features/auth/components/CloudConsentCheckbox';
import { normalizeEmail, validateEmail, validateOtp, validatePassword } from '@/features/auth/domain/validation';
import { useAuthStore } from '@/features/auth/state/authStore';
import { useFinishSignIn } from '@/features/auth/state/useFinishSignIn';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { useTheme } from '@/theme/ThemeProvider';

/** Email + password sign-in / sign-up (Supabase Auth). Google/Apple shown as planned, never faked. */
export default function AuthScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const params = useLocalSearchParams<{ mode?: string }>();
  const configured = useAuthStore((s) => s.configured);
  const signIn = useAuthStore((s) => s.signIn);
  const signUp = useAuthStore((s) => s.signUp);
  const verifySignUpCode = useAuthStore((s) => s.verifySignUpCode);
  const resendSignUpCode = useAuthStore((s) => s.resendSignUpCode);
  const hadConsent = useProfileStore((s) => !!s.cloudConsentAt);
  const finish = useFinishSignIn();

  const [mode, setMode] = useState<'signIn' | 'signUp'>(params.mode === 'signIn' ? 'signIn' : 'signUp');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(hadConsent);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmSentTo, setConfirmSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [codeSubmitted, setCodeSubmitted] = useState(false);
  const [resent, setResent] = useState(false);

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
    if (result.needsEmailConfirmation) {
      setConfirmSentTo(normalizeEmail(email));
      setPassword('');
      return;
    }
    await finish();
  };

  const submitCode = async () => {
    if (!confirmSentTo) return;
    setCodeSubmitted(true);
    setFormError(null);
    if (validateOtp(code)) return;
    setLoading(true);
    const result = await verifySignUpCode(confirmSentTo, code);
    setLoading(false);
    if (!result.ok) return setFormError(t(result.errorKey));
    await finish();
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

  if (confirmSentTo) {
    return (
      <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
        <AppText variant="title" accessibilityRole="header">
          {t('auth.checkEmailTitle')}
        </AppText>
        <AppText variant="body" tone="secondary">
          {t('auth.checkEmailBody', { email: confirmSentTo })}
        </AppText>
        <TextField
          label={t('auth.code')}
          value={code}
          onChangeText={setCode}
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          maxLength={12}
          error={codeSubmitted && validateOtp(code) ? t('auth.errors.codeInvalid') : null}
        />
        {formError ? (
          <AppText variant="body" tone="danger" accessibilityLiveRegion="assertive">
            {formError}
          </AppText>
        ) : null}
        <Button label={t('auth.verifyCode')} size="lg" loading={loading} onPress={() => void submitCode()} />
        <Button
          label={resent ? t('auth.codeResent') : t('auth.resendCode')}
          variant="ghost"
          disabled={resent}
          onPress={async () => {
            const r = await resendSignUpCode(confirmSentTo);
            if (r.ok) setResent(true);
            else setFormError(t(r.errorKey));
          }}
        />
        <AppText variant="caption" tone="secondary">
          {t('auth.linkFallback')}
        </AppText>
        <Button
          label={t('auth.backToSignIn')}
          variant="secondary"
          onPress={() => {
            setConfirmSentTo(null);
            setMode('signIn');
            setFormError(null);
            setSubmitted(false);
          }}
        />
      </StackScreen>
    );
  }

  return (
    <StackScreen>
      <AppText variant="title" accessibilityRole="header" style={{ marginBottom: spacing.lg }}>
        {mode === 'signUp' ? t('auth.signUpTitle') : t('auth.signInTitle')}
      </AppText>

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
        {mode === 'signIn' ? (
          <Button
            label={t('auth.forgotPassword')}
            variant="ghost"
            onPress={() => router.push({ pathname: '/reset-password', params: email ? { email: normalizeEmail(email) } : {} })}
          />
        ) : null}

        <CloudConsentCheckbox checked={consent} onChange={setConsent} />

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
