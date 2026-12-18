// RevenueCat → Supabase webhook (Deno Edge Function). NOT deployed yet: needs the RevenueCat
// account (founder approval). Deploy with JWT verification off, because RevenueCat does not send a
// Supabase token; the shared Authorization secret below protects it instead:
//   npx supabase functions deploy revenuecat-webhook --no-verify-jwt
// Secrets (Supabase › Edge Functions › Secrets), never in the app or the repo:
//   REVENUECAT_WEBHOOK_AUTH   exact Authorization header value configured in RevenueCat
//   REVENUECAT_ENTITLEMENT_ID entitlement identifier in RevenueCat (default "pro")
//   REVENUECAT_ALLOW_SANDBOX  "true" while TestFlight testers should get Pro (sandbox purchases)
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { planWebhook, safeEqual, type RevenueCatEvent } from '../_shared/revenuecat.ts';

const json = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'method not allowed' });
  const expected = Deno.env.get('REVENUECAT_WEBHOOK_AUTH') ?? '';
  if (expected.length < 20 || !safeEqual(req.headers.get('Authorization') ?? '', expected)) return json(401, { error: 'unauthorized' });

  let event: RevenueCatEvent;
  try {
    const body = await req.json();
    event = (body && typeof body === 'object' && 'event' in body ? body.event : null) as RevenueCatEvent;
    if (!event || typeof event !== 'object') return json(400, { error: 'no event' });
  } catch {
    return json(400, { error: 'invalid json' });
  }

  const plan = planWebhook(event, {
    entitlementId: Deno.env.get('REVENUECAT_ENTITLEMENT_ID') ?? 'pro',
    allowSandbox: (Deno.env.get('REVENUECAT_ALLOW_SANDBOX') ?? 'true') === 'true',
    nowMs: Date.now(),
  });
  // 200 for ignored events too, otherwise RevenueCat keeps retrying them.
  if (plan.action === 'ignore') return json(200, { result: 'ignored', reason: plan.reason });

  const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', { auth: { persistSession: false } });
  const { data, error } = await admin.rpc('apply_revenuecat_event', {
    p_event_id: plan.eventId,
    p_event_type: plan.eventType,
    p_user_ids: plan.userIds,
    p_mode: plan.action,
    p_values: plan.action === 'upsert' ? plan.write : plan.patch,
  });
  if (error) {
    // Never log the payload (it identifies the user); the event id is enough to find it in RevenueCat.
    console.error('apply_revenuecat_event failed', plan.eventId, error.code);
    return json(500, { error: 'apply failed' });
  }
  return json(200, { result: data });
});
