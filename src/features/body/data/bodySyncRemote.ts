import type { SupabaseClient } from '@supabase/supabase-js';

/** Version of the (draft) consent text shown on the body screen. Pending legal review. */
export const BODY_LOG_CONSENT_VERSION = 'draft-2026-12';

type Client = Pick<SupabaseClient, 'from'>;

/** Audit-trail entry for giving or withdrawing the body-log sync consent. */
export async function recordBodyLogConsent(client: Client, granted: boolean): Promise<void> {
  const { error } = await client.from('consents').insert({ consent_type: 'body_log_sync', granted, document_version: BODY_LOG_CONSENT_VERSION });
  if (error) throw new Error(`consents: ${error.code ?? 'error'}`);
}

/** Withdrawal: removes every server row of the body log (RLS limits it to the caller's own). */
export async function deleteRemoteBodyLogs(client: Client, userId: string): Promise<void> {
  const { error } = await client.from('body_logs').delete().eq('user_id', userId);
  if (error) throw new Error(`body_logs: ${error.code ?? 'error'}`);
}
