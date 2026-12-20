import type { SupabaseClient } from '@supabase/supabase-js';

import { toOpenReport, type ModerationAction, type OpenReport } from '../domain/moderation';

/**
 * Admin-only moderation calls (supabase/migrations/20261220000001_moderation.sql). The server
 * refuses every call from someone who is not in app_admins; the app only hides the screen.
 */
type Client = Pick<SupabaseClient, 'rpc'>;

export async function fetchIsAdmin(client: Client): Promise<boolean> {
  const { data, error } = await client.rpc('admin_is_admin');
  if (error) throw new Error(`admin_is_admin: ${error.code ?? 'error'}`);
  return data === true;
}

export async function fetchOpenReports(client: Client): Promise<OpenReport[]> {
  const { data, error } = await client.rpc('admin_open_reports');
  if (error) throw new Error(`admin_open_reports: ${error.code ?? 'error'}`);
  return ((data ?? []) as Record<string, unknown>[]).map(toOpenReport);
}

export async function moderate(client: Client, reportId: string, action: ModerationAction): Promise<boolean> {
  const { data, error } = await client.rpc('admin_moderate', { p_report: reportId, p_action: action });
  if (error) throw new Error(`admin_moderate: ${error.code ?? 'error'}`);
  return data === 'done';
}
