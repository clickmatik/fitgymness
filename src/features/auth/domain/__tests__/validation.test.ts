import { authErrorKey, normalizeEmail, validateEmail, validatePassword } from '../validation';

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
});
