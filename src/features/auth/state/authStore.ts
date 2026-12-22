import type { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { create } from 'zustand';

import { useNotificationsStore } from '@/features/notifications/state/notificationsStore';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

import { parseAuthCallback } from '../domain/callback';
import { authErrorKey, isExistingAccountSignUp, normalizeEmail, normalizeOtp } from '../domain/validation';

/**
 * Where the link in the confirmation email should send the user: back into the app
 * (`/auth-callback`). Supabase only honours it when the URL is in the project's
 * Redirect URLs allow list (supabase/README.md); otherwise it falls back to the Site URL.
 */
export function authRedirectUrl(): string {
  return Linking.createURL('auth-callback');
}

export type AuthResult = { ok: true; needsEmailConfirmation?: boolean } | { ok: false; errorKey: string };

interface AuthState {
  configured: boolean;
  ready: boolean;
  session: Session | null;
  init: () => () => void;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signUp: (email: string, password: string) => Promise<AuthResult>;
  /** Confirms a new account with the code from the sign-up email (signs in on success). */
  verifySignUpCode: (email: string, code: string) => Promise<AuthResult>;
  resendSignUpCode: (email: string) => Promise<AuthResult>;
  /** Signs in from the URL the confirmation email link opened (tokens in the fragment). */
  completeFromLink: (url: string | null) => Promise<AuthResult | null>;
  /** Sends the password-recovery email (code). Always reports success to avoid revealing which emails exist. */
  requestPasswordReset: (email: string) => Promise<AuthResult>;
  /** Verifies the recovery code (signs in) and sets the new password. */
  resetPassword: (email: string, code: string, newPassword: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<AuthResult>;
}

const NOT_CONFIGURED: AuthResult = { ok: false, errorKey: 'auth.errors.notConfigured' };

/** Email/password auth via Supabase. Google/Apple: planned (needs developer accounts). */
export const useAuthStore = create<AuthState>()((set) => ({
  configured: isSupabaseConfigured,
  ready: !isSupabaseConfigured,
  session: null,

  init: () => {
    if (!supabase) return () => undefined;
    void supabase.auth
      .getSession()
      .then(({ data }) => set({ session: data.session, ready: true }))
      .catch(() => set({ ready: true }));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => set({ session, ready: true }));
    return () => data.subscription.unsubscribe();
  },

  signIn: async (email, password) => {
    if (!supabase) return NOT_CONFIGURED;
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: normalizeEmail(email), password });
      return error ? { ok: false, errorKey: authErrorKey(error) } : { ok: true };
    } catch (e) {
      return { ok: false, errorKey: authErrorKey({ message: String(e) }) };
    }
  },

  signUp: async (email, password) => {
    if (!supabase) return NOT_CONFIGURED;
    try {
      const { data, error } = await supabase.auth.signUp({ email: normalizeEmail(email), password, options: { emailRedirectTo: authRedirectUrl() } });
      if (error) return { ok: false, errorKey: authErrorKey(error) };
      // An email that already has a confirmed account gets a fake success with no identities
      // (Supabase hides which emails exist) and no email is sent: tell the user to sign in instead.
      if (isExistingAccountSignUp(data.user)) return { ok: false, errorKey: 'auth.errors.alreadyRegistered' };
      // With email confirmation enabled (Supabase default) no session is returned yet.
      return { ok: true, needsEmailConfirmation: !data.session };
    } catch (e) {
      return { ok: false, errorKey: authErrorKey({ message: String(e) }) };
    }
  },

  verifySignUpCode: async (email, code) => {
    if (!supabase) return NOT_CONFIGURED;
    try {
      const { error } = await supabase.auth.verifyOtp({ email: normalizeEmail(email), token: normalizeOtp(code), type: 'email' });
      return error ? { ok: false, errorKey: authErrorKey(error) } : { ok: true };
    } catch (e) {
      return { ok: false, errorKey: authErrorKey({ message: String(e) }) };
    }
  },

  resendSignUpCode: async (email) => {
    if (!supabase) return NOT_CONFIGURED;
    try {
      const { error } = await supabase.auth.resend({ type: 'signup', email: normalizeEmail(email), options: { emailRedirectTo: authRedirectUrl() } });
      return error ? { ok: false, errorKey: authErrorKey(error) } : { ok: true };
    } catch (e) {
      return { ok: false, errorKey: authErrorKey({ message: String(e) }) };
    }
  },

  completeFromLink: async (url) => {
    if (!supabase) return NOT_CONFIGURED;
    const parsed = parseAuthCallback(url);
    if (parsed.kind === 'none') return null;
    if (parsed.kind === 'error') return { ok: false, errorKey: 'auth.errors.linkInvalid' };
    try {
      const { error } = await supabase.auth.setSession({ access_token: parsed.accessToken, refresh_token: parsed.refreshToken });
      return error ? { ok: false, errorKey: authErrorKey(error) } : { ok: true };
    } catch (e) {
      return { ok: false, errorKey: authErrorKey({ message: String(e) }) };
    }
  },

  requestPasswordReset: async (email) => {
    if (!supabase) return NOT_CONFIGURED;
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(normalizeEmail(email));
      if (!error) return { ok: true };
      const key = authErrorKey(error);
      // Only rate-limit and network problems are surfaced; anything else looks like success.
      return key === 'auth.errors.rateLimited' || key === 'auth.errors.network' ? { ok: false, errorKey: key } : { ok: true };
    } catch (e) {
      return { ok: false, errorKey: authErrorKey({ message: String(e) }) };
    }
  },

  resetPassword: async (email, code, newPassword) => {
    if (!supabase) return NOT_CONFIGURED;
    try {
      // A code is single-use: if it was already verified (e.g. the new password was
      // rejected on a first try), the recovery session exists and we only retry the update.
      const { data: current } = await supabase.auth.getSession();
      if (current.session?.user.email?.toLowerCase() !== normalizeEmail(email)) {
        const { error: vErr } = await supabase.auth.verifyOtp({ email: normalizeEmail(email), token: normalizeOtp(code), type: 'recovery' });
        if (vErr) return { ok: false, errorKey: authErrorKey(vErr) };
      }
      const { error: uErr } = await supabase.auth.updateUser({ password: newPassword });
      return uErr ? { ok: false, errorKey: authErrorKey(uErr) } : { ok: true };
    } catch (e) {
      return { ok: false, errorKey: authErrorKey({ message: String(e) }) };
    }
  },

  signOut: async () => {
    if (!supabase) return;
    // Stop Friends pushes to this phone for the account that is leaving.
    await useNotificationsStore.getState().forgetDevice();
    await supabase.auth.signOut().catch(() => undefined);
    set({ session: null });
  },

  deleteAccount: async () => {
    if (!supabase) return NOT_CONFIGURED;
    const { error } = await supabase.rpc('delete_my_account');
    if (error) return { ok: false, errorKey: 'auth.errors.deleteFailed' };
    await supabase.auth.signOut().catch(() => undefined);
    set({ session: null });
    return { ok: true };
  },
}));
