// AI coach chat (Deno Edge Function). FITGYMNESS_MASTER §5.7 / §7.4. NOT deployed yet.
// Deploy (JWT verification ON: only signed-in users):
//   npx supabase functions deploy coach-chat
// Secrets (Supabase › Edge Functions › Secrets), never in the app or the repo:
//   ANTHROPIC_API_KEY  Claude API key. Missing → development mode: clearly labelled simulated
//                      replies, counted apart from real usage. Nothing is presented as real AI.
//   COACH_MODEL        Claude model id (optional; default below).
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
//
// Flow: verify the user → validate the body → require the ai_processing consent → plan from the
// server entitlement → reserve one message atomically (quota + idempotency) → call the model →
// record token usage. Message text and the data summary are never stored or logged.
import Anthropic from 'npm:@anthropic-ai/sdk@1.22.0';
import { createClient } from 'npm:@supabase/supabase-js@2';

import {
  COACH_QUOTAS,
  coachContextBlock,
  coachSystemPrompt,
  hasAiConsent,
  planFromEntitlement,
  refusalReply,
  remaining,
  simulatedReply,
  validateCoachRequest,
  type CoachRequest,
} from '../_shared/coach.ts';

// Founder decision 2026-12-18: Claude Sonnet 5.5 (balance of quality and cost).
const DEFAULT_MODEL = 'claude-sonnet-5-5';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

interface ModelResult {
  text: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
}

async function askClaude(apiKey: string, model: string, request: CoachRequest): Promise<ModelResult> {
  const client = new Anthropic({ apiKey, timeout: 60_000, maxRetries: 1 });
  const params = {
    model,
    max_tokens: 4000,
    // Chat: short answers; low effort keeps latency and cost down.
    output_config: { effort: 'low' as const },
    system: [
      // Fixed prompt first and cached; the per-user data block after the breakpoint.
      { type: 'text' as const, text: coachSystemPrompt(request.locale), cache_control: { type: 'ephemeral' as const } },
      { type: 'text' as const, text: coachContextBlock(request.locale, request.context) },
    ],
    messages: request.messages.map((m) => ({ role: m.role, content: m.text })),
  };
  // Haiku has no server-side fallback; the larger models fall back on a policy decline.
  const response = model.startsWith('claude-haiku')
    ? await client.messages.create(params)
    : await client.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });

  const usage = response.usage;
  const tokens = { inputTokens: (usage.input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0), outputTokens: usage.output_tokens ?? 0 };
  if (response.stop_reason === 'refusal') return { text: refusalReply(request.locale), model: response.model, ...tokens };
  const text = response.content
    .map((b) => (b.type === 'text' ? b.text : ''))
    .join('')
    .trim();
  if (!text) throw new Error('empty reply');
  return { text, model: response.model, ...tokens };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });

  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const authHeader = req.headers.get('Authorization') ?? '';
  const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY') ?? '', { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } });
  const { data: auth, error: authError } = await userClient.auth.getUser();
  if (authError || !auth.user) return json(401, { error: 'unauthorized' });
  const userId = auth.user.id;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'invalid_json' });
  }
  const parsed = validateCoachRequest(body);
  if (!parsed.ok) return json(400, { error: 'invalid_request', field: parsed.error });
  const request = parsed.request;

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', { auth: { persistSession: false } });

  const consent = await admin.from('consents').select('granted').eq('user_id', userId).eq('consent_type', 'ai_processing').order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (consent.error) return json(500, { error: 'consent_check_failed' });
  if (!hasAiConsent(consent.data)) return json(403, { error: 'no_consent' });

  const entitlement = await admin.from('subscription_entitlements').select('plan, status, expires_at').eq('user_id', userId).maybeSingle();
  // A missing table or row means Free (same as the app).
  const plan = planFromEntitlement(entitlement.error ? null : entitlement.data, Date.now());
  const limits = COACH_QUOTAS[plan];

  const apiKey = Deno.env.get('ANTHROPIC_API_KEY') ?? '';
  const simulated = apiKey.length === 0;

  const reserve = await admin.rpc('reserve_ai_usage', {
    p_request_id: request.requestId,
    p_user_id: userId,
    p_feature: 'coach',
    p_simulated: simulated,
    p_daily_limit: limits.daily,
    p_monthly_limit: limits.monthly,
  });
  if (reserve.error) {
    console.error('reserve_ai_usage failed', reserve.error.code);
    return json(500, { error: 'quota_check_failed' });
  }
  const r = reserve.data as { result: string; used_today?: number; used_month?: number };
  const quota = { plan, dailyLimit: limits.daily, monthlyLimit: limits.monthly, usedToday: r.used_today ?? 0, usedMonth: r.used_month ?? 0 };
  if (r.result === 'duplicate') return json(409, { error: 'duplicate_request' });
  if (r.result === 'over_daily' || r.result === 'over_monthly') {
    return json(429, { error: r.result, plan, simulated, remaining: remaining(quota) });
  }

  const finish = (values: Record<string, unknown>) =>
    admin.from('ai_usage_records').update({ ...values, updated_at: new Date().toISOString() }).eq('id', request.requestId);

  if (simulated) {
    await finish({ status: 'ok', provider: 'mock', model: 'mock' });
    return json(200, { reply: simulatedReply(request.locale, request), simulated: true, plan, remaining: remaining(quota) });
  }

  try {
    const model = Deno.env.get('COACH_MODEL') || DEFAULT_MODEL;
    const result = await askClaude(apiKey, model, request);
    await finish({ status: 'ok', provider: 'anthropic', model: result.model, input_tokens: result.inputTokens, output_tokens: result.outputTokens });
    return json(200, { reply: result.text, simulated: false, plan, remaining: remaining(quota) });
  } catch (e) {
    // Failed requests do not count against the quota. Never log the conversation.
    await finish({ status: 'error', provider: 'anthropic' });
    console.error('coach model call failed', e instanceof Anthropic.APIError ? e.status : 'network');
    return json(502, { error: 'ai_unavailable' });
  }
});
