import type { SupabaseClient } from '@supabase/supabase-js';

import type { AiUsageRow, ConsentRow, ServerRecordsInput, SocialRecordsInput } from '../domain/exportData';

const TIMEOUT_MS = 10_000;

/**
 * Server-only records of the signed-in user for the data export: the consent
 * history and the AI coach usage ledger (RLS returns only the caller's rows).
 * Any failure (offline, timeout, server error) is reported as "unavailable",
 * never as an empty history.
 */
export async function fetchServerRecords(client: Pick<SupabaseClient, 'from' | 'rpc'>, accountCreatedAt: string | null): Promise<ServerRecordsInput> {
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
    const [consentsRes, usageRes, social] = await Promise.race([Promise.all([consentsQuery, usageQuery, fetchSocialRecords(client)]), timeout]);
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
    return { status: 'included', accountCreatedAt: normalizeIso(accountCreatedAt), consents, aiUsage, social };
  } catch {
    return { status: 'unavailable' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The caller's Friends data (own profile, friends and requests, blocks, own posts, supports given).
 * Returns null on any failure so the rest of the export still works and says the part is missing.
 */
async function fetchSocialRecords(client: Pick<SupabaseClient, 'from' | 'rpc'>): Promise<SocialRecordsInput | null> {
  try {
    const [profileRes, connRes, blockedRes, postsRes, supportsRes, rivalriesRes, mutedRes, notifRes, devicesRes] = await Promise.all([
      client.from('social_profiles').select('handle, display_name, share_activity, rivalry_opt_in, created_at').limit(1),
      client.rpc('social_connections'),
      client.rpc('social_blocked_users'),
      client.from('activity_events').select('kind, payload, occurred_at, created_at').order('occurred_at', { ascending: true }).limit(5000),
      client.from('supports').select('event_id, created_at').order('created_at', { ascending: true }).limit(5000),
      client.rpc('social_rivalries', { p_limit: 100 }),
      client.rpc('social_rivalry_muted'),
      client.from('notification_settings').select('friend_requests, supports, rivalry').limit(1),
      client.from('push_tokens').select('platform, created_at').order('created_at', { ascending: true }).limit(20),
    ]);
    if (profileRes.error || connRes.error || blockedRes.error || postsRes.error || supportsRes.error || rivalriesRes.error || mutedRes.error || notifRes.error || devicesRes.error) return null;
    const rows = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);
    const iso = (v: unknown) => normalizeIso(typeof v === 'string' ? v : null) ?? '';
    const txt = (v: unknown) => (typeof v === 'string' ? v : '');
    const p = rows(profileRes.data)[0];
    return {
      profile: p ? { handle: txt(p.handle), display_name: txt(p.display_name), share_activity: p.share_activity === true, created_at: iso(p.created_at) } : null,
      connections: rows(connRes.data).map((r) => ({ handle: txt(r.handle), display_name: txt(r.display_name), state: txt(r.state), since: iso(r.since) })),
      blocked: rows(blockedRes.data).map((r) => ({ handle: txt(r.handle), display_name: txt(r.display_name), blocked_at: iso(r.blocked_at) })),
      posts: rows(postsRes.data).map((r) => ({ kind: txt(r.kind), payload: r.payload ?? null, occurred_at: iso(r.occurred_at), created_at: iso(r.created_at) })),
      supportsGiven: rows(supportsRes.data).map((r) => ({ event_id: txt(r.event_id), created_at: iso(r.created_at) })),
      rivalryOptIn: p?.rivalry_opt_in === true,
      rivalries: rows(rivalriesRes.data).map((r) => ({
        direction: txt(r.direction),
        handle: txt(r.handle),
        exercise_id: txt(r.exercise_id),
        sender_weight_kg: Number(r.sender_weight_kg) || 0,
        sender_reps: Number(r.sender_reps) || 0,
        recipient_weight_kg: Number(r.recipient_weight_kg) || 0,
        recipient_reps: Number(r.recipient_reps) || 0,
        phrase_id: txt(r.phrase_id),
        created_at: iso(r.created_at),
      })),
      rivalryMuted: rows(mutedRes.data).map((r) => ({ handle: txt(r.handle) })),
      notifications: (() => {
        const n = rows(notifRes.data)[0];
        return n ? { friend_requests: n.friend_requests !== false, supports: n.supports !== false, rivalry: n.rivalry !== false } : null;
      })(),
      pushDevices: rows(devicesRes.data).map((r) => ({ platform: txt(r.platform), created_at: iso(r.created_at) })),
    };
  } catch {
    return null;
  }
}

function normalizeIso(value: string | null): string | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}
