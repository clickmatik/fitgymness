import type { SupabaseClient } from '@supabase/supabase-js';

import { goalsToRemote, type GoalsSnapshot, type RemoteNutritionGoalsRow } from '../domain/goalsSync';

/** Version of the (draft) consent text shown in the calculator. Pending legal review. */
export const BODY_METRICS_CONSENT_VERSION = 'draft-2026-12';

const COLUMNS =
  'sex, height_cm, weight_kg, activity, goal, pace, screening, target_kcal, target_protein_g, target_carbs_g, target_fat_g, target_method, targets_set_at, updated_at';

type Client = Pick<SupabaseClient, 'from'>;

/** Uploads the local copy; the server ignores it if its own copy is newer (skip_stale trigger). */
export async function upsertNutritionGoals(client: Client, userId: string, snapshot: GoalsSnapshot, updatedAt: string): Promise<void> {
  const { error } = await client.from('nutrition_goals').upsert({ user_id: userId, ...goalsToRemote(snapshot), updated_at: updatedAt }, { onConflict: 'user_id' });
  if (error) throw new Error(`nutrition_goals: ${error.code ?? 'error'}`);
}

export async function fetchNutritionGoals(client: Client, userId: string): Promise<RemoteNutritionGoalsRow | null> {
  const { data, error } = await client.from('nutrition_goals').select(COLUMNS).eq('user_id', userId).maybeSingle<RemoteNutritionGoalsRow>();
  if (error) throw new Error(`nutrition_goals: ${error.code ?? 'error'}`);
  return data ?? null;
}

/** Audit-trail entry for giving or withdrawing the body-measurements sync consent. */
export async function recordBodyMetricsConsent(client: Client, granted: boolean): Promise<void> {
  const { error } = await client.from('consents').insert({ consent_type: 'body_metrics_sync', granted, document_version: BODY_METRICS_CONSENT_VERSION });
  if (error) throw new Error(`consents: ${error.code ?? 'error'}`);
}

/** Withdrawal: removes the server copy (the device keeps its own). */
export async function deleteNutritionGoals(client: Client, userId: string): Promise<void> {
  const { error } = await client.from('nutrition_goals').delete().eq('user_id', userId);
  if (error) throw new Error(`nutrition_goals: ${error.code ?? 'error'}`);
}
