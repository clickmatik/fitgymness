import { activePlan, annualPerMonth, annualSavingPercent, canUse, entitlementFromRow, LOCKED_PRO_FEATURES, PRO_FEATURES, type Entitlement } from '../plans';

const NOW = '2026-12-18T12:00:00.000Z';
const pro = (over: Partial<Entitlement> = {}): Entitlement => ({ plan: 'pro', status: 'active', expiresAt: '2027-01-18T12:00:00.000Z', willRenew: true, ...over });

describe('activePlan', () => {
  it('is free without an entitlement or with a free one', () => {
    expect(activePlan(null, NOW)).toBe('free');
    expect(activePlan(pro({ plan: 'free' }), NOW)).toBe('free');
  });
  it('is pro while active, in grace, with a billing issue or cancelled but not expired', () => {
    for (const status of ['active', 'grace_period', 'billing_issue', 'cancelled'] as const) expect(activePlan(pro({ status }), NOW)).toBe('pro');
    expect(activePlan(pro({ expiresAt: null }), NOW)).toBe('pro');
  });
  it('is free once expired by status or by date', () => {
    expect(activePlan(pro({ status: 'expired' }), NOW)).toBe('free');
    expect(activePlan(pro({ expiresAt: NOW }), NOW)).toBe('free');
    expect(activePlan(pro({ status: 'cancelled', expiresAt: '2026-12-01T00:00:00.000Z' }), NOW)).toBe('free');
  });
});

describe('canUse', () => {
  it('locks only listed features for free users', () => {
    expect(canUse('aiCoach', 'free')).toBe(false);
    expect(canUse('aiCoach', 'pro')).toBe(true);
    expect(canUse('pantry', 'free')).toBe(true); // existing free feature: not locked without the founder's OK
  });
  it('locked features are all Pro features', () => {
    for (const f of LOCKED_PRO_FEATURES) expect(PRO_FEATURES).toContain(f);
  });
});

describe('prices', () => {
  it('annual saving is rounded down and never negative', () => {
    expect(annualSavingPercent(7.99, 49.99)).toBe(47); // 95,88 → 49,99 = 47,86 %
    expect(annualSavingPercent(5, 60)).toBe(0);
    expect(annualSavingPercent(5, 80)).toBe(0);
    expect(annualSavingPercent(0, 10)).toBe(0);
  });
  it('annual per month', () => {
    expect(annualPerMonth(49.99)).toBe(4.17);
  });
});

describe('entitlementFromRow', () => {
  it('parses a server row', () => {
    expect(entitlementFromRow({ plan: 'pro', status: 'active', expires_at: '2027-01-18T12:00:00+00:00', will_renew: true })).toEqual(pro());
    expect(entitlementFromRow({ plan: 'pro', status: 'cancelled', expires_at: null, will_renew: false })).toEqual(pro({ status: 'cancelled', expiresAt: null, willRenew: false }));
  });
  it('rejects anything unexpected', () => {
    expect(entitlementFromRow(null)).toBeNull();
    expect(entitlementFromRow({ plan: 'gold', status: 'active' })).toBeNull();
    expect(entitlementFromRow({ plan: 'pro', status: 'weird' })).toBeNull();
    expect(entitlementFromRow({ plan: 'pro', status: 'active', expires_at: 'not a date' })).toBeNull();
  });
});
