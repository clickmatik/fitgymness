import type { SupabaseClient } from '@supabase/supabase-js';

import type { ConsentRow, ServerRecordsInput } from '../domain/exportData';

const TIMEOUT_MS = 10_000;

/**
 * Server-only records of the signed-in user for the data export: the consent
 * history (RLS returns only the caller's rows). Any failure (offline, timeout,
 * server error) is reported as "unavailable", never as an empty history.
 */
export async function fetchServerRecords(client: Pick<SupabaseClient, 'from'>, accountCreatedAt: string | null): Promise<ServerRecordsInput> {
  try {
    const query = client
      .from('consents')
      .select('consent_type, granted, document_version, created_at')
      .order('created_at', { ascending: true })
      .limit(1000);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS);
    });
    const { data, error } = await Promise.race([query, timeout]).finally(() => clearTimeout(timer));
    if (error || !Array.isArray(data)) return { status: 'unavailable' };
    const consents: ConsentRow[] = (data as Record<string, unknown>[]).map((r) => ({
      consent_type: String(r.consent_type),
      granted: r.granted === true,
      document_version: String(r.document_version),
      created_at: new Date(String(r.created_at)).toISOString(),
    }));
    return { status: 'included', accountCreatedAt: normalizeIso(accountCreatedAt), consents };
  } catch {
    return { status: 'unavailable' };
  }
}

function normalizeIso(value: string | null): string | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}
