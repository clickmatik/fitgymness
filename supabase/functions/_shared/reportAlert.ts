/**
 * Report alert e-mail (founder decision 2026-12-20): every new report sends the admins a short
 * notice so they can act within 24 h. Pure logic, Jest-tested; the Edge Function only does I/O.
 * The e-mail carries NO personal data: no names, handles, note or post text. The admin opens
 * the app (Perfil › Moderación) to see the details.
 */

/** Shape of a Supabase Database Webhook body for an INSERT. */
export interface DbWebhookBody {
  type?: unknown;
  table?: unknown;
  schema?: unknown;
  record?: Record<string, unknown> | null;
}

export const REPORT_REASONS = ['spam', 'harassment', 'inappropriate', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

const REASON_ES: Record<ReportReason, string> = {
  spam: 'spam',
  harassment: 'acoso',
  inappropriate: 'contenido inapropiado',
  other: 'otro motivo',
};

export type AlertPlan =
  | { action: 'ignore'; reason: 'not_report_insert' | 'not_open' }
  | { action: 'send'; reportId: string; subject: string; text: string };

/** Decides whether a webhook body is a new open report and builds the e-mail. */
export function planReportAlert(body: DbWebhookBody, openCount: number | null): AlertPlan {
  const r = body.record;
  if (body.type !== 'INSERT' || body.table !== 'reports' || body.schema !== 'public' || !r || typeof r.id !== 'string') {
    return { action: 'ignore', reason: 'not_report_insert' };
  }
  if (r.status !== undefined && r.status !== 'open') return { action: 'ignore', reason: 'not_open' };
  const reason = (REPORT_REASONS as readonly string[]).includes(String(r.reason)) ? (r.reason as ReportReason) : 'other';
  const target = typeof r.event_id === 'string' ? 'una publicación' : 'una persona';
  const pending = openCount != null && openCount > 0 ? `\nDenuncias pendientes en total: ${openCount}.` : '';
  return {
    action: 'send',
    reportId: r.id,
    subject: 'Fitgymness: nueva denuncia por revisar',
    text:
      `Han denunciado ${target} por ${REASON_ES[reason]}.${pending}\n\n` +
      'Revísala en la app: Perfil › Moderación. Apple pide actuar en menos de 24 horas.\n\n' +
      'Este aviso no incluye datos personales a propósito.',
  };
}

/** Comma-separated recipient list from a secret, keeping only plausible addresses. */
export function parseRecipients(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))
    .slice(0, 5);
}
