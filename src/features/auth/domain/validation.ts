/** Pure validation for auth forms. Server-side rules (Supabase Auth) remain authoritative. */
export const MIN_PASSWORD_LENGTH = 8;

export type AuthFieldError = 'emailInvalid' | 'passwordTooShort' | 'passwordWeak' | null;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateEmail(email: string): AuthFieldError {
  const e = normalizeEmail(email);
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 254 ? null : 'emailInvalid';
}

export function validatePassword(password: string): AuthFieldError {
  if (password.length < MIN_PASSWORD_LENGTH) return 'passwordTooShort';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'passwordWeak';
  return null;
}

/** Maps Supabase Auth error messages/codes to stable i18n keys (never show raw server text). */
export function authErrorKey(error: { code?: string; message?: string; status?: number } | null): string {
  if (!error) return 'auth.errors.generic';
  const code = error.code ?? '';
  const msg = (error.message ?? '').toLowerCase();
  if (code === 'invalid_credentials' || msg.includes('invalid login')) return 'auth.errors.invalidCredentials';
  if (code === 'user_already_exists' || code === 'email_exists' || msg.includes('already registered')) return 'auth.errors.alreadyRegistered';
  if (code === 'email_not_confirmed' || msg.includes('not confirmed')) return 'auth.errors.emailNotConfirmed';
  if (code === 'weak_password' || msg.includes('password')) return 'auth.errors.weakPassword';
  if (code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit' || error.status === 429) return 'auth.errors.rateLimited';
  if (msg.includes('network') || msg.includes('fetch')) return 'auth.errors.network';
  return 'auth.errors.generic';
}
