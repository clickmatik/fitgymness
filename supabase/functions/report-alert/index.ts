// New report → e-mail to the admins (Deno Edge Function). PREPARED, NOT DEPLOYED: it needs an
// e-mail provider, which the founder has not chosen yet (same decision as the auth SMTP).
// Written for Resend's HTTP API (https://resend.com/docs/api-reference/emails/send-email); swap
// sendEmail() if another provider is chosen. Called by a Supabase Database Webhook on INSERT into
// public.reports, so JWT verification is off and a shared secret header protects it:
//   npx supabase functions deploy report-alert --no-verify-jwt
// Secrets (Supabase › Edge Functions › Secrets), never in the app or the repo:
//   REPORT_ALERT_AUTH   long random value; the webhook sends it as the Authorization header
//   REPORT_ALERT_TO     admin address(es), comma-separated
//   REPORT_ALERT_FROM   verified sender, e.g. "Fitgymness <avisos@yourdomain>"
//   RESEND_API_KEY      provider key. Without it the function does nothing (answers "skipped").
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { safeEqual } from '../_shared/revenuecat.ts';
import { parseRecipients, planReportAlert, type DbWebhookBody } from '../_shared/reportAlert.ts';

const json = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

async function sendEmail(key: string, from: string, to: string[], subject: string, text: string): Promise<boolean> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to, subject, text }),
  });
  return res.ok;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'method not allowed' });
  const expected = Deno.env.get('REPORT_ALERT_AUTH') ?? '';
  if (expected.length < 20 || !safeEqual(req.headers.get('Authorization') ?? '', expected)) return json(401, { error: 'unauthorized' });

  let body: DbWebhookBody;
  try {
    body = (await req.json()) as DbWebhookBody;
  } catch {
    return json(400, { error: 'invalid json' });
  }

  const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', { auth: { persistSession: false } });
  const { count } = await admin.from('reports').select('id', { count: 'exact', head: true }).eq('status', 'open');
  const plan = planReportAlert(body, count ?? null);
  if (plan.action === 'ignore') return json(200, { result: 'ignored', reason: plan.reason });

  const key = Deno.env.get('RESEND_API_KEY') ?? '';
  const to = parseRecipients(Deno.env.get('REPORT_ALERT_TO'));
  const from = Deno.env.get('REPORT_ALERT_FROM') ?? '';
  if (!key || to.length === 0 || !from) return json(200, { result: 'skipped', reason: 'email not configured' });

  // Never log the report content; the id is enough to find it.
  const ok = await sendEmail(key, from, to, plan.subject, plan.text);
  if (!ok) {
    console.error('report-alert send failed', plan.reportId);
    return json(502, { error: 'send failed' });
  }
  return json(200, { result: 'sent' });
});
