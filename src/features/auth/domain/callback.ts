/**
 * Parses the URL Supabase redirects to after the user taps the link in an auth
 * email (sign-up confirmation). Supabase JS uses the implicit flow by default,
 * so a success carries the session tokens in the URL fragment
 * (`#access_token=…&refresh_token=…`); a failure carries `error_description`.
 * Pure: no React, no Supabase.
 */
export type AuthCallback =
  | { kind: 'session'; accessToken: string; refreshToken: string }
  | { kind: 'error'; code: string | null }
  | { kind: 'none' };

function paramsOf(url: string): URLSearchParams {
  const merged = new URLSearchParams();
  const hashAt = url.indexOf('#');
  const queryAt = url.indexOf('?');
  const query = queryAt >= 0 ? url.slice(queryAt + 1, hashAt > queryAt ? hashAt : undefined) : '';
  const hash = hashAt >= 0 ? url.slice(hashAt + 1) : '';
  for (const part of [query, hash]) {
    for (const [k, v] of new URLSearchParams(part)) merged.set(k, v);
  }
  return merged;
}

export function parseAuthCallback(url: string | null | undefined): AuthCallback {
  if (!url) return { kind: 'none' };
  const p = paramsOf(url);
  const accessToken = p.get('access_token');
  const refreshToken = p.get('refresh_token');
  if (accessToken && refreshToken) return { kind: 'session', accessToken, refreshToken };
  if (p.get('error') || p.get('error_code') || p.get('error_description')) return { kind: 'error', code: p.get('error_code') ?? p.get('error') };
  return { kind: 'none' };
}
