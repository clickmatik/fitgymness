import { create } from 'zustand';

import { supabase } from '@/lib/supabase';

import * as remote from '../data/moderationRemote';
import type { ModerationAction, OpenReport } from '../domain/moderation';

interface ModerationState {
  /** Account the state belongs to; isAdmin is false until the server says otherwise. */
  userId: string | null;
  isAdmin: boolean;
  reports: OpenReport[];
  status: 'idle' | 'loading' | 'ready' | 'error';
  /** Asks the server whether this account is an admin and, if so, loads the open reports. */
  load: (userId: string | null) => Promise<void>;
  act: (reportId: string, action: ModerationAction) => Promise<boolean>;
}

export const useModerationStore = create<ModerationState>()((set, get) => ({
  userId: null,
  isAdmin: false,
  reports: [],
  status: 'idle',
  load: async (userId) => {
    if (get().userId !== userId) set({ userId, isAdmin: false, reports: [], status: 'idle' });
    if (!supabase || !userId) return;
    if (get().status !== 'ready') set({ status: 'loading' });
    try {
      const isAdmin = await remote.fetchIsAdmin(supabase);
      const reports = isAdmin ? await remote.fetchOpenReports(supabase) : [];
      if (get().userId === userId) set({ isAdmin, reports, status: 'ready' });
    } catch {
      set({ status: 'error' });
    }
  },
  act: async (reportId, action) => {
    if (!supabase) return false;
    try {
      const ok = await remote.moderate(supabase, reportId, action);
      await get().load(get().userId);
      return ok;
    } catch {
      return false;
    }
  },
}));
