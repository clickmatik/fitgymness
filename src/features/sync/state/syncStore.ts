import { create } from 'zustand';

import { getDb } from '@/db/client';
import { useAuthStore } from '@/features/auth/state/authStore';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

import { useBodySyncStore } from '@/features/body/state/bodySyncStore';
import { useCustomExercisesStore } from '@/features/exercises/state/customExercisesStore';
import { useFavoritesStore } from '@/features/exercises/state/favoritesStore';
import { fetchNutritionGoals, upsertNutritionGoals } from '@/features/nutrition/data/goalsRemote';
import { goalsFromRemote } from '@/features/nutrition/domain/goalsSync';
import { useDiaryStore } from '@/features/nutrition/state/diaryStore';
import { useNutritionGoalsStore } from '@/features/nutrition/state/nutritionGoalsStore';
import { useRoutineStore } from '@/features/routines/state/routineStore';
import { useWorkoutStore } from '@/features/workouts/state/workoutStore';

import { META_LAST_PULL, pullChanges } from '../data/pullEngine';
import { createSupabaseSink, createSupabaseSource } from '../data/supabaseRemote';
import { CONSENT_GATED_TABLES, countPending, getMeta, META_LAST_PUSH, META_OWNER, pushPending, setMeta, type SyncTable } from '../data/syncEngine';
import { decideSync } from '../domain/ownership';
import { preferencesFromRemote, shouldApplyRemoteProfile, type RemotePreferencesRow, type RemoteProfileRow } from '../domain/profileMerge';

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
      equipment: p.equipment,
      avoided_exercises: p.avoidedExercises,
      limitations: p.limitations,
      diet: p.diet,
      allergens: p.allergens,
      household_size: p.householdSize,
      cooking_minutes: p.cookingMinutes,
      food_budget: p.foodBudget,
      meals_per_day: p.mealsPerDay,
      training_time: p.trainingTime,
      bedtime_minutes: p.bedtimeMinutes,
      wake_minutes: p.wakeMinutes,
      water_goal_ml: p.waterGoalMl,
      updated_at: dirtyAt,
    },
    { onConflict: 'user_id' },
  );
  if (tErr) throw new Error(`training_preferences: ${tErr.message}`);
  useProfileStore.getState().clearProfileDirty(dirtyAt);
  useProfileStore.getState().setProfileRemoteAt(dirtyAt);
}

let applyingRemoteProfile = false;
/** True while sync writes server values into local settings (they must not count as local edits). */
export const isApplyingRemoteProfile = () => applyingRemoteProfile;

/** Restores profile + training preferences from the server when its copy is newer (e.g. a new phone). */
async function pullProfile(userId: string): Promise<void> {
  if (!supabase) return;
  const { data: profile, error } = await supabase
    .from('profiles')
    .select('display_name, birth_date, weight_unit, wellbeing_mode, onboarding_completed_at, updated_at')
    .eq('id', userId)
    .maybeSingle<RemoteProfileRow>();
  if (error) throw new Error(`profiles: ${error.code ?? 'error'}`);
  const local = useProfileStore.getState();
  if (!profile || !shouldApplyRemoteProfile({ remoteUpdatedAt: profile.updated_at, localDirtyAt: local.profileDirtyAt, lastRemoteAt: local.profileRemoteAt })) return;
  const { data: prefs, error: pErr } = await supabase
    .from('training_preferences')
    .select('goals, experience, weekly_days, session_minutes, location, equipment, avoided_exercises, limitations, diet, allergens, household_size, cooking_minutes, food_budget, meals_per_day, training_time, bedtime_minutes, wake_minutes, water_goal_ml')
    .eq('user_id', userId)
    .maybeSingle<RemotePreferencesRow>();
  if (pErr) throw new Error(`training_preferences: ${pErr.code ?? 'error'}`);

  applyingRemoteProfile = true;
  try {
    const settings = useSettingsStore.getState();
    if (profile.display_name) settings.setDisplayName(profile.display_name);
    if (profile.weight_unit === 'kg' || profile.weight_unit === 'lb') settings.setWeightUnit(profile.weight_unit);
    if (profile.wellbeing_mode != null) settings.setWellbeingMode(profile.wellbeing_mode);
    local.applyRemote({
      birthDate: profile.birth_date,
      preferences: prefs ? preferencesFromRemote(prefs) : null,
      onboardingCompletedAt: profile.onboarding_completed_at,
      remoteAt: new Date(Date.parse(profile.updated_at)).toISOString(),
    });
  } finally {
    applyingRemoteProfile = false;
  }
}

/** Calculator data: only with the separate body-measurements consent. Push, then pull if newer. */
async function syncNutritionGoals(userId: string): Promise<void> {
  if (!supabase) return;
  const local = useNutritionGoalsStore.getState();
  if (!local.syncConsentAt) return;
  const dirtyAt = local.dirtyAt;
  if (dirtyAt) {
    await upsertNutritionGoals(supabase, userId, { inputs: local.inputs, screening: local.screening, targets: local.targets }, dirtyAt);
    useNutritionGoalsStore.getState().clearDirty(dirtyAt);
    useNutritionGoalsStore.getState().setRemoteAt(dirtyAt);
  }
  const row = await fetchNutritionGoals(supabase, userId);
  const now = useNutritionGoalsStore.getState();
  if (!now.syncConsentAt || !row) return;
  if (shouldApplyRemoteProfile({ remoteUpdatedAt: row.updated_at, localDirtyAt: now.dirtyAt, lastRemoteAt: now.remoteAt })) {
    now.applyRemote(goalsFromRemote(row), new Date(Date.parse(row.updated_at)).toISOString());
  }
}

/** Records the cloud-storage consent server-side (append-only audit trail). */
export async function recordCloudConsent(): Promise<void> {
  if (!supabase) return;
  await supabase.from('consents').insert({ consent_type: 'health_data_processing', granted: true, document_version: CONSENT_VERSION });
}

let running: Promise<void> | null = null;

/** Resolves once no sync run is in progress (never starts one). */
export function whenSyncIdle(): Promise<void> {
  return running ?? Promise.resolve();
}

/** Tables whose separate consent was not given on this device: never uploaded nor downloaded. */
function gatedTables(): readonly SyncTable[] {
  return useBodySyncStore.getState().syncConsentAt ? [] : CONSENT_GATED_TABLES;
}

export const useSyncStore = create<SyncState>()((set) => ({
  status: isSupabaseConfigured ? 'idle' : 'off',
  reasonKey: isSupabaseConfigured ? null : 'sync.reasons.notConfigured',
  pendingCount: 0,
  lastSyncedAt: null,

  refreshPending: async () => {
    try {
      const db = await getDb();
      set({ pendingCount: await countPending(db, gatedTables()), lastSyncedAt: await getMeta(db, META_LAST_PUSH) });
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
        set({ status: 'off', reasonKey: `sync.reasons.${decision.reason}`, pendingCount: await countPending(db, gatedTables()) });
        return;
      }
      if (decision.kind === 'blocked') {
        set({ status: 'blocked', reasonKey: 'sync.reasons.ownerMismatch', pendingCount: await countPending(db, gatedTables()) });
        return;
      }
      set({ status: 'syncing', reasonKey: null });
      try {
        if (decision.kind === 'claimAndPush') await setMeta(db, META_OWNER, userId);
        if (!supabase) throw new Error('Supabase not configured');
        await pushProfile(userId as string);
        // Push first so local edits are on the server before we compare with it.
        await pushPending(db, createSupabaseSink(supabase), undefined, gatedTables());
        const pulled = await pullChanges(db, createSupabaseSource(supabase), { skip: gatedTables() });
        await pullProfile(userId as string);
        await syncNutritionGoals(userId as string);
        const now = new Date().toISOString();
        await setMeta(db, META_LAST_PUSH, now);
        await setMeta(db, META_LAST_PULL, now);
        if (pulled.applied > 0) {
          // Custom exercises first: the other screens resolve names and tracking types from them.
          await useCustomExercisesStore.getState().refresh();
          await Promise.all([
            useWorkoutStore.getState().refreshHistory(),
            useRoutineStore.getState().refresh(),
            useDiaryStore.getState().refresh(),
            useFavoritesStore.getState().refresh(),
          ]);
        }
        set({ status: 'synced', lastSyncedAt: now, pendingCount: await countPending(db, gatedTables()) });
      } catch {
        // Never surface raw server errors (may contain data); keep rows pending for retry.
        set({ status: 'error', reasonKey: 'sync.reasons.failed', pendingCount: await countPending(db, gatedTables()) });
      }
    })().finally(() => {
      running = null;
    });
    return running;
  },
}));
