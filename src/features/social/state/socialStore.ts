import { create } from 'zustand';

import { supabase } from '@/lib/supabase';

import * as remote from '../data/socialRemote';
import { toggleSupport, type BlockedUser, type Connection, type FeedItem, type ReportReason, type RequestResult, type ShareRequest, type ShareResult, type SocialProfile } from '../domain/social';

export type SocialStatus = 'idle' | 'loading' | 'ready' | 'error';
export type SaveProfileResult = 'ok' | 'taken' | 'error';
export type ShareOutcome = ShareResult | 'no_profile' | 'error';

interface SocialState {
  /** Account the loaded data belongs to (another account on this device starts clean). */
  userId: string | null;
  status: SocialStatus;
  /** null = this account has no social profile yet. */
  profile: SocialProfile | null;
  connections: Connection[];
  blocked: BlockedUser[];
  feed: FeedItem[];
  load: (userId: string) => Promise<void>;
  refresh: () => Promise<void>;
  saveProfile: (p: { handle: string; displayName: string; shareActivity: boolean }) => Promise<SaveProfileResult>;
  deleteProfile: () => Promise<boolean>;
  deleteActivity: () => Promise<boolean>;
  sendRequest: (handle: string) => Promise<RequestResult | 'error'>;
  respond: (friendshipId: string, accept: boolean) => Promise<boolean>;
  remove: (userId: string) => Promise<boolean>;
  block: (userId: string) => Promise<boolean>;
  unblock: (userId: string) => Promise<boolean>;
  setSupport: (eventId: string, on: boolean) => Promise<boolean>;
  report: (userId: string, eventId: string | null, reason: ReportReason, note: string) => Promise<boolean>;
  share: (req: ShareRequest) => Promise<ShareOutcome>;
  reset: () => void;
}

const EMPTY = { userId: null, status: 'idle' as SocialStatus, profile: null, connections: [], blocked: [], feed: [] };

/** Online-only social state (nothing is stored on the device). */
export const useSocialStore = create<SocialState>()((set, get) => {
  /** Runs a remote call; false on any failure. */
  const attempt = async (fn: (client: remote.Client, userId: string) => Promise<unknown>, thenRefresh = true): Promise<boolean> => {
    const userId = get().userId;
    if (!supabase || !userId) return false;
    try {
      await fn(supabase, userId);
      if (thenRefresh) await get().refresh();
      return true;
    } catch {
      return false;
    }
  };

  return {
    ...EMPTY,
    load: async (userId) => {
      if (get().userId !== userId) set({ ...EMPTY, userId });
      await get().refresh();
    },
    refresh: async () => {
      const userId = get().userId;
      if (!supabase || !userId) return;
      if (get().status !== 'ready') set({ status: 'loading' });
      try {
        const profile = await remote.fetchMyProfile(supabase, userId);
        if (!profile) {
          set({ status: 'ready', profile: null, connections: [], blocked: [], feed: [] });
          return;
        }
        const [connections, blocked, feed] = await Promise.all([remote.fetchConnections(supabase), remote.fetchBlocked(supabase), remote.fetchFeed(supabase)]);
        if (get().userId === userId) set({ status: 'ready', profile, connections, blocked, feed });
      } catch {
        set({ status: 'error' });
      }
    },
    saveProfile: async (p) => {
      const userId = get().userId;
      if (!supabase || !userId) return 'error';
      try {
        const profile = await remote.saveMyProfile(supabase, userId, p, get().profile != null);
        set({ profile });
        await get().refresh();
        return 'ok';
      } catch (e) {
        return e instanceof remote.SocialError && e.pgCode === '23505' ? 'taken' : 'error';
      }
    },
    deleteProfile: () => attempt((c, id) => remote.deleteMyProfile(c, id)),
    deleteActivity: () => attempt((c, id) => remote.deleteMyActivity(c, id)),
    sendRequest: async (handle) => {
      if (!supabase || !get().userId) return 'error';
      try {
        const result = await remote.sendFriendRequest(supabase, handle);
        if (result === 'sent' || result === 'accepted') await get().refresh();
        return result;
      } catch {
        return 'error';
      }
    },
    respond: (friendshipId, accept) => attempt((c) => remote.respondFriendRequest(c, friendshipId, accept)),
    remove: (userId) => attempt((c) => remote.removeFriend(c, userId)),
    block: (userId) => attempt((c) => remote.blockUser(c, userId)),
    unblock: (userId) => attempt((c) => remote.unblockUser(c, userId)),
    setSupport: async (eventId, on) => {
      const before = get().feed;
      set({ feed: toggleSupport(before, eventId, on) });
      const ok = await attempt((c) => remote.setSupport(c, eventId, on), false);
      if (!ok) set({ feed: toggleSupport(get().feed, eventId, !on) });
      return ok;
    },
    report: async (userId, eventId, reason, note) => {
      if (!supabase || !get().userId) return false;
      try {
        return await remote.reportUser(supabase, userId, eventId, reason, note);
      } catch {
        return false;
      }
    },
    share: async (req) => {
      if (!supabase || !get().userId) return 'error';
      if (!get().profile) return 'no_profile';
      try {
        const result = await remote.shareActivity(supabase, req);
        if (result === 'shared') await get().refresh();
        return result;
      } catch {
        return 'error';
      }
    },
    reset: () => set(EMPTY),
  };
});
