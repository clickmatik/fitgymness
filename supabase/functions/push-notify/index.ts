// Friends push notifications (Deno Edge Function). PREPARED, NOT DEPLOYED: push needs a
// development / TestFlight build with push credentials (Apple Developer account), so it waits on
// that. Called by Supabase Database Webhooks on:
//   friendships INSERT + UPDATE, supports INSERT, rivalry_events INSERT
// with JWT verification off and a shared secret header:
//   npx supabase functions deploy push-notify --no-verify-jwt
// Secrets (Supabase › Edge Functions › Secrets), never in the app or the repo:
//   PUSH_WEBHOOK_AUTH   long random value; every webhook sends it as the Authorization header
//   EXPO_ACCESS_TOKEN   optional; only if "enhanced push security" is turned on in Expo
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.
// Sends through Expo's push service: https://docs.expo.dev/push-notifications/sending-notifications/
import { createClient } from 'npm:@supabase/supabase-js@2';

import { buildMessages, chunk, deadTokens, isPushTable } from '../_shared/push.ts';
import { safeEqual } from '../_shared/revenuecat.ts';

const json = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'method not allowed' });
  const expected = Deno.env.get('PUSH_WEBHOOK_AUTH') ?? '';
  if (expected.length < 20 || !safeEqual(req.headers.get('Authorization') ?? '', expected)) return json(401, { error: 'unauthorized' });

  let body: { type?: unknown; table?: unknown; schema?: unknown; record?: unknown };
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'invalid json' });
  }
  if (body.schema !== 'public' || !isPushTable(body.table) || typeof body.type !== 'string' || !body.record || typeof body.record !== 'object') {
    return json(200, { result: 'ignored' });
  }

  const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', { auth: { persistSession: false } });
  const { data, error } = await admin.rpc('push_plan', { p_table: body.table, p_type: body.type, p_record: body.record });
  if (error) {
    console.error('push_plan failed', error.code);
    return json(500, { error: 'plan failed' });
  }
  const messages = buildMessages((data ?? []) as Record<string, unknown>[]);
  if (messages.length === 0) return json(200, { result: 'nothing to send' });

  const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
  const accessToken = Deno.env.get('EXPO_ACCESS_TOKEN');
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const dead: string[] = [];
  let failed = 0;
  for (const batch of chunk(messages)) {
    const res = await fetch('https://exp.host/--/api/v2/push/send', { method: 'POST', headers, body: JSON.stringify(batch) });
    if (!res.ok) {
      failed += batch.length;
      continue;
    }
    dead.push(...deadTokens(batch, await res.json()));
  }
  if (dead.length > 0) await admin.rpc('push_forget', { p_tokens: dead });
  // Never log tokens or names; counts are enough.
  if (failed > 0) console.error('push send failed', failed);
  return json(200, { result: 'sent', count: messages.length - failed, forgotten: dead.length });
});
