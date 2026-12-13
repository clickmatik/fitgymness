import 'expo-sqlite/localStorage/install';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

/**
 * Supabase client, or null when the project is not configured.
 *
 * Only the project URL and the public anon/publishable key ship in the app —
 * both are designed to be public and every table is protected by Row Level
 * Security (supabase/migrations). Secrets never belong in EXPO_PUBLIC_* vars.
 *
 * Sessions are persisted with expo-sqlite's localStorage (app sandbox), as in
 * Supabase's Expo guide. Hardening (encrypted at rest) is tracked in ROADMAP.
 */
const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';

export const isSupabaseConfigured = url.startsWith('http') && key.length > 20;

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url, key, {
      auth: {
        storage: localStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;

// Refresh tokens only while the app is in the foreground (Supabase RN guidance).
if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void supabase.auth.startAutoRefresh();
    else void supabase.auth.stopAutoRefresh();
  });
}
