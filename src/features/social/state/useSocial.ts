import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { useAuthStore } from '@/features/auth/state/authStore';
import { isSupabaseConfigured } from '@/lib/supabase';

import { newSupports, unseenRivalries } from '../domain/social';

import { useSocialSeenStore } from './seenStore';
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

/** New things in Friends for the signed-in user: incoming requests and new supports on own posts. */
export function useSocialNews(): { requests: number; supports: number; rivalries: number; total: number } {
  const userId = useSocialStore((s) => s.userId);
  const status = useSocialStore((s) => s.status);
  const connections = useSocialStore((s) => s.connections);
  const feed = useSocialStore((s) => s.feed);
  const rivalries = useSocialStore((s) => s.rivalries);
  const seen = useSocialSeenStore((s) => (userId ? s.byUser[userId] : undefined));
  if (!userId || status !== 'ready') return { requests: 0, supports: 0, rivalries: 0, total: 0 };
  const requests = connections.filter((c) => c.state === 'incoming').length;
  const supports = newSupports(feed, seen ?? {});
  const teases = unseenRivalries(rivalries);
  return { requests, supports, rivalries: teases, total: requests + supports + teases };
}
