import { create } from 'zustand';

import { getDb } from '@/db/client';
import { useAuthStore } from '@/features/auth/state/authStore';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

import { countPending, getMeta, META_LAST_PUSH, META_OWNER, pushPending, setMeta, type RemoteSink } from '../data/syncEngine';
import { decideSync } from '../domain/ownership';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error' | 'blocked' | 'off';

interface SyncState {
  status: SyncStatus;
  /** i18n key describing why sync is off/blocked/failed. */
  reasonKey: string | null;
  pendingCount: number;
  lastSyncedAt: string | null;
  refreshPending: () => Promise<void>;
  syncNow: () => Promise<void>;
}

const CONSENT_VERSION = 'draft-2026-12';

const supabaseSink: RemoteSink = {
  upsert: async (table, rows) => {
    if (!supabase) throw new Error('Supabase not configured');
    const { error } = await supabase.from(table).upsert(rows, { onConflict: 'id' });
    if (error) throw new Error(`${table}: ${error.code ?? ''} ${error.message}`);
  },
};

async function pushProfile(userId: string): Promise<void> {
  if (!supabase) return;
  const profile = useProfileStore.getState();
  const dirtyAt = profile.profileDirtyAt;
  if (!dirtyAt) return;
  const settings = useSettingsStore.getState();
  const language = settings.language === 'system' ? null : settings.language;
  const { error: pErr } = await supabase
    .from('profiles')
    .update({
      display_name: settings.displayName,
      birth_date: profile.birthDate,
      weight_unit: settings.weightUnit,
      wellbeing_mode: settings.wellbeingMode,
      onboarding_completed_at: profile.onboardingCompletedAt,
      updated_at: dirtyAt,
      ...(language ? { language } : {}),
    })
    .eq('id', userId);
  if (pErr) throw new Error(`profiles: ${pErr.message}`);
  const p = profile.preferences;
  const { error: tErr } = await supabase.from('training_preferences').upsert(
    {
      user_id: userId,
      goals: p.goals,
      experience: p.experience,
      weekly_days: p.weeklyDays,
      session_minutes: p.sessionMinutes,
      location: p.location,
      limitations: p.limitations,
      updated_at: dirtyAt,
    },
    { onConflict: 'user_id' },
  );
  if (tErr) throw new Error(`training_preferences: ${tErr.message}`);
  useProfileStore.getState().clearProfileDirty(dirtyAt);
}

/** Records the cloud-storage consent server-side (append-only audit trail). */
export async function recordCloudConsent(): Promise<void> {
  if (!supabase) return;
  await supabase.from('consents').insert({ consent_type: 'health_data_processing', granted: true, document_version: CONSENT_VERSION });
}

let running: Promise<void> | null = null;

export const useSyncStore = create<SyncState>()((set) => ({
  status: isSupabaseConfigured ? 'idle' : 'off',
  reasonKey: isSupabaseConfigured ? null : 'sync.reasons.notConfigured',
  pendingCount: 0,
  lastSyncedAt: null,

  refreshPending: async () => {
    try {
      const db = await getDb();
      set({ pendingCount: await countPending(db), lastSyncedAt: await getMeta(db, META_LAST_PUSH) });
    } catch {
      // Local DB errors are surfaced by the workout store.
    }
  },

  syncNow: () => {
    if (running) return running;
    running = (async () => {
      const db = await getDb();
      const userId = useAuthStore.getState().session?.user.id ?? null;
      const decision = decideSync({
        configured: isSupabaseConfigured,
        userId,
        localOwnerId: await getMeta(db, META_OWNER),
        cloudConsent: !!useProfileStore.getState().cloudConsentAt,
      });
      if (decision.kind === 'skip') {
        set({ status: 'off', reasonKey: `sync.reasons.${decision.reason}`, pendingCount: await countPending(db) });
        return;
      }
      if (decision.kind === 'blocked') {
        set({ status: 'blocked', reasonKey: 'sync.reasons.ownerMismatch', pendingCount: await countPending(db) });
        return;
      }
      set({ status: 'syncing', reasonKey: null });
      try {
        if (decision.kind === 'claimAndPush') await setMeta(db, META_OWNER, userId);
        await pushProfile(userId as string);
        await pushPending(db, supabaseSink);
        const now = new Date().toISOString();
        await setMeta(db, META_LAST_PUSH, now);
        set({ status: 'synced', lastSyncedAt: now, pendingCount: await countPending(db) });
      } catch {
        // Never surface raw server errors (may contain data); keep rows pending for retry.
        set({ status: 'error', reasonKey: 'sync.reasons.failed', pendingCount: await countPending(db) });
      }
    })().finally(() => {
      running = null;
    });
    return running;
  },
}));
