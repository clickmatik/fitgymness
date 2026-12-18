import { candidateUserIds, isStale, planWebhook, safeEqual, type RevenueCatEvent } from '../revenuecat';

const USER = '6fcc7d7e-e1b9-4401-ba83-cf8e2e8ffe5c';
const OPTS = { entitlementId: 'pro', allowSandbox: true, nowMs: Date.parse('2026-12-18T12:00:00Z') };
const ev = (over: Partial<RevenueCatEvent> = {}): RevenueCatEvent => ({
  id: 'evt_1',
  type: 'INITIAL_PURCHASE',
  app_user_id: USER,
  original_app_user_id: '$RCAnonymousID:abc',
  aliases: ['$RCAnonymousID:abc', USER],
  entitlement_ids: ['pro'],
  product_id: 'fitgymness_pro_monthly',
  period_type: 'NORMAL',
  expiration_at_ms: Date.parse('2027-01-18T12:00:00Z'),
  store: 'APP_STORE',
  environment: 'PRODUCTION',
  event_timestamp_ms: Date.parse('2026-12-18T11:59:00Z'),
  ...over,
});

describe('planWebhook', () => {
  it('grants Pro on a purchase', () => {
    expect(planWebhook(ev(), OPTS)).toEqual({
      action: 'upsert',
      eventId: 'evt_1',
      eventType: 'INITIAL_PURCHASE',
      userIds: [USER],
      write: { plan: 'pro', status: 'active', product_id: 'fitgymness_pro_monthly', store: 'app_store', period: 'monthly', expires_at: '2027-01-18T12:00:00.000Z', will_renew: true, last_event_at: '2026-12-18T11:59:00.000Z' },
    });
  });

  it('detects annual, trial and non-renewing lifetime products', () => {
    const annual = planWebhook(ev({ product_id: 'fitgymness_pro_annual:p1y' }), OPTS);
    expect(annual.action === 'upsert' && annual.write.period).toBe('annual');
    const trial = planWebhook(ev({ period_type: 'TRIAL' }), OPTS);
    expect(trial.action === 'upsert' && trial.write.period).toBe('trial');
    const life = planWebhook(ev({ type: 'NON_RENEWING_PURCHASE', expiration_at_ms: null, store: 'STRIPE' }), OPTS);
    expect(life.action === 'upsert' && [life.write.period, life.write.will_renew, life.write.store, life.write.expires_at]).toEqual(['lifetime', false, null, null]);
  });

  it('keeps access on cancellation and billing issue, removes it on expiration', () => {
    expect(planWebhook(ev({ type: 'CANCELLATION' }), OPTS)).toMatchObject({ action: 'patch', patch: { status: 'cancelled', will_renew: false, expires_at: '2027-01-18T12:00:00.000Z' } });
    expect(planWebhook(ev({ type: 'BILLING_ISSUE' }), OPTS)).toMatchObject({ action: 'patch', patch: { status: 'billing_issue' } });
    expect(planWebhook(ev({ type: 'EXPIRATION' }), OPTS)).toMatchObject({ action: 'patch', patch: { plan: 'free', status: 'expired' } });
  });

  it('expires the previous owner on a transfer', () => {
    expect(planWebhook(ev({ type: 'TRANSFER', transferred_from: [USER], transferred_to: ['other'] }), OPTS)).toMatchObject({ action: 'patch', userIds: [USER], patch: { plan: 'free', status: 'expired' } });
  });

  it('ignores test, malformed, other entitlements, unknown users, unhandled types and (optionally) sandbox', () => {
    expect(planWebhook(ev({ type: 'TEST' }), OPTS)).toEqual({ action: 'ignore', reason: 'test' });
    expect(planWebhook(ev({ id: undefined }), OPTS)).toEqual({ action: 'ignore', reason: 'malformed' });
    expect(planWebhook(ev({ entitlement_ids: ['gold'] }), OPTS)).toEqual({ action: 'ignore', reason: 'other entitlement' });
    expect(planWebhook(ev({ entitlement_ids: null }), OPTS)).toEqual({ action: 'ignore', reason: 'other entitlement' });
    expect(planWebhook(ev({ app_user_id: '$RCAnonymousID:x', aliases: [] }), OPTS)).toEqual({ action: 'ignore', reason: 'no user' });
    expect(planWebhook(ev({ type: 'SUBSCRIPTION_PAUSED' }), OPTS)).toEqual({ action: 'ignore', reason: 'unhandled SUBSCRIPTION_PAUSED' });
    expect(planWebhook(ev({ environment: 'SANDBOX' }), { ...OPTS, allowSandbox: false })).toEqual({ action: 'ignore', reason: 'sandbox' });
  });
});

describe('helpers', () => {
  it('candidateUserIds keeps UUIDs once, lower-cased, in order', () => {
    expect(candidateUserIds([USER.toUpperCase(), ['$RCAnonymousID:a', USER], 42, null])).toEqual([USER]);
  });
  it('safeEqual', () => {
    expect(safeEqual('Bearer abc', 'Bearer abc')).toBe(true);
    expect(safeEqual('Bearer abc', 'Bearer abd')).toBe(false);
    expect(safeEqual('short', 'longer value')).toBe(false);
  });
  it('isStale', () => {
    expect(isStale('2026-12-18T10:00:00Z', '2026-12-18T11:00:00Z')).toBe(true);
    expect(isStale('2026-12-18T12:00:00Z', '2026-12-18T11:00:00Z')).toBe(false);
    expect(isStale('2026-12-18T12:00:00Z', null)).toBe(false);
  });
});
