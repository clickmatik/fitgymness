import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { useAuthStore } from '@/features/auth/state/authStore';
import { isSupabaseConfigured } from '@/lib/supabase';

import { useSocialStore } from './socialStore';

/**
 * Signed-in user for the social screens; (re)loads the social data each time the screen gains
 * focus. `configured` is false in builds without a server.
 */
export function useSocialSession(): { configured: boolean; userId: string | null } {
  const userId = useAuthStore((s) => s.session?.user.id ?? null);
  const load = useSocialStore((s) => s.load);
  const reset = useSocialStore((s) => s.reset);
  useFocusEffect(
    useCallback(() => {
      if (userId) void load(userId);
      else reset();
    }, [userId, load, reset]),
  );
  return { configured: isSupabaseConfigured, userId };
}
