import type { SupabaseClient } from '@supabase/supabase-js';

import type { AiUsageRow, ConsentRow, ServerRecordsInput } from '../domain/exportData';

const TIMEOUT_MS = 10_000;

/**
 * Server-only records of the signed-in user for the data export: the consent
 * history and the AI coach usage ledger (RLS returns only the caller's rows).
 * Any failure (offline, timeout, server error) is reported as "unavailable",
 * never as an empty history.
 */
export async function fetchServerRecords(client: Pick<SupabaseClient, 'from'>, accountCreatedAt: string | null): Promise<ServerRecordsInput> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const consentsQuery = client.from('consents').select('consent_type, granted, document_version, created_at').order('created_at', { ascending: true }).limit(1000);
    const usageQuery = client
      .from('ai_usage_records')
      .select('feature, status, simulated, model, input_tokens, output_tokens, created_at')
      .order('created_at', { ascending: true })
      .limit(5000);
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS);
    });
    const [consentsRes, usageRes] = await Promise.race([Promise.all([consentsQuery, usageQuery]), timeout]);
    if (consentsRes.error || !Array.isArray(consentsRes.data) || usageRes.error || !Array.isArray(usageRes.data)) return { status: 'unavailable' };
    const consents: ConsentRow[] = (consentsRes.data as Record<string, unknown>[]).map((r) => ({
      consent_type: String(r.consent_type),
      granted: r.granted === true,
      document_version: String(r.document_version),
      created_at: new Date(String(r.created_at)).toISOString(),
    }));
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    const aiUsage: AiUsageRow[] = (usageRes.data as Record<string, unknown>[]).map((r) => ({
      feature: String(r.feature),
      status: String(r.status),
      simulated: r.simulated === true,
      model: typeof r.model === 'string' ? r.model : null,
      input_tokens: num(r.input_tokens),
      output_tokens: num(r.output_tokens),
      created_at: new Date(String(r.created_at)).toISOString(),
    }));
    return { status: 'included', accountCreatedAt: normalizeIso(accountCreatedAt), consents, aiUsage };
  } catch {
    return { status: 'unavailable' };
  } finally {
    clearTimeout(timer);
  }
}

function normalizeIso(value: string | null): string | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}
