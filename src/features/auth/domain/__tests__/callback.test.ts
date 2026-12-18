import { parseAuthCallback } from '../callback';

describe('parseAuthCallback', () => {
  it('reads tokens from the fragment (implicit flow)', () => {
    expect(parseAuthCallback('exp://192.168.1.5:8081/--/auth-callback#access_token=a.b.c&expires_in=3600&refresh_token=r1&token_type=bearer&type=signup')).toEqual({
      kind: 'session',
      accessToken: 'a.b.c',
      refreshToken: 'r1',
    });
  });

  it('reads tokens from the query as well', () => {
    expect(parseAuthCallback('fitgymness://auth-callback?access_token=x&refresh_token=y')).toEqual({ kind: 'session', accessToken: 'x', refreshToken: 'y' });
  });

  it('reports an expired or used link', () => {
    expect(parseAuthCallback('fitgymness://auth-callback#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid')).toEqual({ kind: 'error', code: 'otp_expired' });
  });

  it('returns none without tokens or url', () => {
    expect(parseAuthCallback('fitgymness://auth-callback')).toEqual({ kind: 'none' });
    expect(parseAuthCallback(null)).toEqual({ kind: 'none' });
    expect(parseAuthCallback('fitgymness://auth-callback#access_token=only')).toEqual({ kind: 'none' });
  });
});
