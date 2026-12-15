import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText, Button, StackScreen, TextField } from '@/components/ui';
import { CloudConsentCheckbox } from '@/features/auth/components/CloudConsentCheckbox';
import { normalizeEmail, validateEmail, validateOtp, validatePassword } from '@/features/auth/domain/validation';
import { useAuthStore } from '@/features/auth/state/authStore';
import { useFinishSignIn } from '@/features/auth/state/useFinishSignIn';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * Password recovery with an emailed one-time code (no deep links needed, so it
 * works the same in Expo Go and in store builds). Requires the Supabase "Reset
 * password" email template to include {{ .Token }} — see supabase/README.md.
 */
export default function ResetPasswordScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const params = useLocalSearchParams<{ email?: string }>();
  const requestPasswordReset = useAuthStore((s) => s.requestPasswordReset);
  const resetPassword = useAuthStore((s) => s.resetPassword);
  const hadConsent = useProfileStore((s) => !!s.cloudConsentAt);
  const finish = useFinishSignIn();

  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState(params.email ?? '');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(hadConsent);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const sendCode = async () => {
    setSubmitted(true);
    setFormError(null);
    if (validateEmail(email)) return;
    setLoading(true);
    const r = await requestPasswordReset(email);
    setLoading(false);
    if (!r.ok) return setFormError(t(r.errorKey));
    setEmail(normalizeEmail(email));
    setSubmitted(false);
    setStep('code');
  };

  const confirm = async () => {
    setSubmitted(true);
    setFormError(null);
    if (validateOtp(code) || validatePassword(password)) return;
    if (!consent) return setFormError(t('auth.consentRequired'));
    setLoading(true);
    const r = await resetPassword(email, code, password);
    setLoading(false);
    if (!r.ok) return setFormError(t(r.errorKey));
    await finish({ dismissAll: true });
  };

  const passwordError = submitted ? validatePassword(password) : null;

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
      <AppText variant="title" accessibilityRole="header">
        {t('auth.resetTitle')}
      </AppText>

      {step === 'email' ? (
        <>
          <AppText variant="body" tone="secondary">
            {t('auth.resetBody')}
          </AppText>
          <TextField
            label={t('auth.email')}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            error={submitted && validateEmail(email) ? t('auth.errors.emailInvalid') : null}
          />
          {formError ? (
            <AppText variant="body" tone="danger" accessibilityLiveRegion="assertive">
              {formError}
            </AppText>
          ) : null}
          <Button label={t('auth.sendCode')} size="lg" loading={loading} onPress={() => void sendCode()} />
        </>
      ) : (
        <>
          <AppText variant="body" tone="secondary" accessibilityLiveRegion="polite">
            {t('auth.resetCodeSent', { email })}
          </AppText>
          <TextField
            label={t('auth.code')}
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={12}
            error={submitted && validateOtp(code) ? t('auth.errors.codeInvalid') : null}
          />
          <TextField
            label={t('auth.newPassword')}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            hint={t('auth.passwordHint')}
            error={passwordError ? t(`auth.errors.${passwordError}`) : null}
          />
          <CloudConsentCheckbox checked={consent} onChange={setConsent} />
          {formError ? (
            <AppText variant="body" tone="danger" accessibilityLiveRegion="assertive">
              {formError}
            </AppText>
          ) : null}
          <Button label={t('auth.savePassword')} size="lg" loading={loading} onPress={() => void confirm()} />
          <Button
            label={t('auth.resendCode')}
            variant="ghost"
            onPress={() => {
              setStep('email');
              setCode('');
              setFormError(null);
            }}
          />
        </>
      )}
    </StackScreen>
  );
}
