/**
 * Pure RevenueCat webhook logic (no Deno, no network) so it can be unit-tested with Jest.
 * Used by supabase/functions/revenuecat-webhook/index.ts.
 * Event reference: https://www.revenuecat.com/docs/integrations/webhooks/event-types-and-fields
 *
 * The app identifies purchasers with the Supabase user id (Purchases.logIn(userId)), so the
 * user is found among app_user_id / original_app_user_id / aliases by UUID shape.
 */

export interface RevenueCatEvent {
  id?: unknown;
  type?: unknown;
  app_user_id?: unknown;
  original_app_user_id?: unknown;
  aliases?: unknown;
  transferred_from?: unknown;
  transferred_to?: unknown;
  entitlement_ids?: unknown;
  product_id?: unknown;
  period_type?: unknown;
  expiration_at_ms?: unknown;
  store?: unknown;
  environment?: unknown;
  event_timestamp_ms?: unknown;
}

export interface EntitlementWrite {
  plan: 'free' | 'pro';
  status: 'active' | 'grace_period' | 'billing_issue' | 'cancelled' | 'expired';
  product_id: string | null;
  store: 'app_store' | 'play_store' | 'promotional' | null;
  period: 'monthly' | 'annual' | 'trial' | 'lifetime' | null;
  expires_at: string | null;
  will_renew: boolean;
  last_event_at: string;
}

export type WebhookPlan =
  | { action: 'ignore'; reason: string }
  | { action: 'upsert'; eventId: string; eventType: string; userIds: string[]; write: EntitlementWrite }
  | { action: 'patch'; eventId: string; eventType: string; userIds: string[]; patch: Partial<EntitlementWrite> & { last_event_at: string } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Constant-time string comparison for the Authorization header. */
export function safeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/** Candidate Supabase user ids for an event (UUIDs only, de-duplicated, app_user_id first). */
export function candidateUserIds(ids: unknown[]): string[] {
  const out: string[] = [];
  for (const v of ids.flat()) {
    if (typeof v === 'string' && UUID.test(v) && !out.includes(v.toLowerCase())) out.push(v.toLowerCase());
  }
  return out;
}

const STORES: Record<string, EntitlementWrite['store']> = { APP_STORE: 'app_store', PLAY_STORE: 'play_store', PROMOTIONAL: 'promotional' };

function periodOf(event: RevenueCatEvent, nonRenewing: boolean): EntitlementWrite['period'] {
  if (event.period_type === 'TRIAL') return 'trial';
  if (nonRenewing && event.expiration_at_ms == null) return 'lifetime';
  const product = typeof event.product_id === 'string' ? event.product_id.toLowerCase() : '';
  if (/annual|year|anual/.test(product)) return 'annual';
  if (/month|mensual/.test(product)) return 'monthly';
  return null;
}

function msToIso(v: unknown): string | null {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? new Date(v).toISOString() : null;
}

const GRANTING = new Set(['INITIAL_PURCHASE', 'RENEWAL', 'UNCANCELLATION', 'PRODUCT_CHANGE', 'SUBSCRIPTION_EXTENDED', 'NON_RENEWING_PURCHASE', 'TEMPORARY_ENTITLEMENT_GRANT', 'REFUND_REVERSED']);

/**
 * Decides what one webhook event does to the entitlement table.
 * - Granting events write Pro (active) with the new expiry.
 * - CANCELLATION keeps access until expiry (status cancelled, no renewal); BILLING_ISSUE keeps access.
 * - EXPIRATION removes access. TRANSFER expires the user it moved away from.
 * - Events for other entitlements, TEST and unknown types are ignored.
 */
export function planWebhook(event: RevenueCatEvent, opts: { entitlementId: string; allowSandbox: boolean; nowMs: number }): WebhookPlan {
  const type = typeof event.type === 'string' ? event.type : '';
  const eventId = typeof event.id === 'string' ? event.id : '';
  if (!type || !eventId) return { action: 'ignore', reason: 'malformed' };
  if (type === 'TEST') return { action: 'ignore', reason: 'test' };
  if (event.environment === 'SANDBOX' && !opts.allowSandbox) return { action: 'ignore', reason: 'sandbox' };
  const lastEventAt = msToIso(event.event_timestamp_ms) ?? new Date(opts.nowMs).toISOString();

  if (type === 'TRANSFER') {
    const from = candidateUserIds([event.transferred_from]);
    if (from.length === 0) return { action: 'ignore', reason: 'no user' };
    return { action: 'patch', eventId, eventType: type, userIds: from, patch: { plan: 'free', status: 'expired', will_renew: false, last_event_at: lastEventAt } };
  }

  const entitlements = Array.isArray(event.entitlement_ids) ? event.entitlement_ids : [];
  if (!entitlements.includes(opts.entitlementId)) return { action: 'ignore', reason: 'other entitlement' };
  const userIds = candidateUserIds([event.app_user_id, event.original_app_user_id, Array.isArray(event.aliases) ? event.aliases : []]);
  if (userIds.length === 0) return { action: 'ignore', reason: 'no user' };
  const expiresAt = msToIso(event.expiration_at_ms);

  if (GRANTING.has(type)) {
    const nonRenewing = type === 'NON_RENEWING_PURCHASE';
    return {
      action: 'upsert',
      eventId,
      eventType: type,
      userIds,
      write: {
        plan: 'pro',
        status: 'active',
        product_id: typeof event.product_id === 'string' ? event.product_id.slice(0, 200) : null,
        store: typeof event.store === 'string' ? (STORES[event.store] ?? null) : null,
        period: periodOf(event, nonRenewing),
        expires_at: expiresAt,
        will_renew: !nonRenewing && type !== 'TEMPORARY_ENTITLEMENT_GRANT',
        last_event_at: lastEventAt,
      },
    };
  }
  if (type === 'CANCELLATION') return { action: 'patch', eventId, eventType: type, userIds, patch: { status: 'cancelled', will_renew: false, expires_at: expiresAt, last_event_at: lastEventAt } };
  if (type === 'BILLING_ISSUE') return { action: 'patch', eventId, eventType: type, userIds, patch: { status: 'billing_issue', last_event_at: lastEventAt } };
  if (type === 'EXPIRATION') return { action: 'patch', eventId, eventType: type, userIds, patch: { plan: 'free', status: 'expired', will_renew: false, last_event_at: lastEventAt } };
  return { action: 'ignore', reason: `unhandled ${type}` };
}

/** An older event must never overwrite a newer one (RevenueCat retries can arrive late). */
export function isStale(eventAtIso: string, storedLastEventAt: string | null | undefined): boolean {
  return storedLastEventAt != null && Date.parse(eventAtIso) < Date.parse(storedLastEventAt);
}
