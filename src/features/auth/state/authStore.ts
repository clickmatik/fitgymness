import type { Session } from '@supabase/supabase-js';
import { create } from 'zustand';

import { isSupabaseConfigured, supabase } from '@/lib/supabase';

import { authErrorKey, normalizeEmail } from '../domain/validation';

export type AuthResult = { ok: true; needsEmailConfirmation?: boolean } | { ok: false; errorKey: string };

interface AuthState {
  configured: boolean;
  ready: boolean;
  session: Session | null;
  init: () => () => void;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signUp: (email: string, password: string) => Promise<AuthResult>;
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
      const { data, error } = await supabase.auth.signUp({ email: normalizeEmail(email), password });
      if (error) return { ok: false, errorKey: authErrorKey(error) };
      // With email confirmation enabled (Supabase default) no session is returned yet.
      return { ok: true, needsEmailConfirmation: !data.session };
    } catch (e) {
      return { ok: false, errorKey: authErrorKey({ message: String(e) }) };
    }
  },

  signOut: async () => {
    if (!supabase) return;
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
