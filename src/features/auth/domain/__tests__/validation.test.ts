import { authErrorKey, isExistingAccountSignUp, normalizeEmail, normalizeOtp, validateEmail, validateOtp, validatePassword } from '../validation';

describe('auth validation', () => {
  it('validates and normalizes emails', () => {
    expect(normalizeEmail('  Ana@Example.COM ')).toBe('ana@example.com');
    expect(validateEmail('ana@example.com')).toBeNull();
    expect(validateEmail('ana@example')).toBe('emailInvalid');
    expect(validateEmail('ana example.com')).toBe('emailInvalid');
  });
  it('requires 8+ chars with letters and digits', () => {
    expect(validatePassword('short1')).toBe('passwordTooShort');
    expect(validatePassword('onlyletters')).toBe('passwordWeak');
    expect(validatePassword('12345678')).toBe('passwordWeak');
    expect(validatePassword('fuerte2026')).toBeNull();
  });
  it('maps server errors to safe i18n keys', () => {
    expect(authErrorKey({ code: 'invalid_credentials' })).toBe('auth.errors.invalidCredentials');
    expect(authErrorKey({ code: 'user_already_exists' })).toBe('auth.errors.alreadyRegistered');
    expect(authErrorKey({ status: 429 })).toBe('auth.errors.rateLimited');
    expect(authErrorKey({ message: 'Network request failed' })).toBe('auth.errors.network');
    expect(authErrorKey({ message: 'something odd' })).toBe('auth.errors.generic');
    expect(authErrorKey(null)).toBe('auth.errors.generic');
  });
  it('validates email codes and maps code/password errors', () => {
    expect(normalizeOtp(' 123 456 ')).toBe('123456');
    expect(validateOtp('123-456')).toBeNull();
    expect(validateOtp('12345678')).toBeNull();
    expect(validateOtp('12345')).toBe('codeInvalid');
    expect(validateOtp('abc123')).toBe('codeInvalid');
    expect(authErrorKey({ code: 'otp_expired', message: 'Token has expired or is invalid' })).toBe('auth.errors.codeInvalid');
    expect(authErrorKey({ code: 'same_password' })).toBe('auth.errors.samePassword');
    expect(authErrorKey({ code: 'over_email_send_rate_limit', message: 'email rate limit exceeded' })).toBe('auth.errors.rateLimited');
  });
});

describe('isExistingAccountSignUp', () => {
  it('detects the obfuscated answer for an existing account', () => {
    expect(isExistingAccountSignUp({ identities: [] })).toBe(true);
    expect(isExistingAccountSignUp({ identities: [{ provider: 'email' }] })).toBe(false);
    expect(isExistingAccountSignUp({ identities: null })).toBe(false);
    expect(isExistingAccountSignUp(null)).toBe(false);
  });
});
