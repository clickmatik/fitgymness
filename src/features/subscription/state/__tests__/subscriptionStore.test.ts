import { currentPlan, setEntitlementFetcher, useSubscriptionStore } from '../subscriptionStore';

jest.mock('../../data/entitlementRemote', () => ({ fetchOwnEntitlement: async () => null }));


describe('subscriptionStore', () => {
  beforeEach(() => useSubscriptionStore.setState({ entitlement: null, loaded: false, devPlan: null }));

  it('loads the server entitlement and derives the plan', async () => {
    setEntitlementFetcher(async () => ({ plan: 'pro', status: 'active', expiresAt: '2999-01-01T00:00:00.000Z', willRenew: true }));
    await useSubscriptionStore.getState().refresh();
    const s = useSubscriptionStore.getState();
    expect(s.loaded).toBe(true);
    expect(currentPlan(s)).toBe('pro');
  });

  it('falls back to free when the fetch fails', async () => {
    setEntitlementFetcher(async () => {
      throw new Error('offline');
    });
    await useSubscriptionStore.getState().refresh();
    expect(currentPlan(useSubscriptionStore.getState())).toBe('free');
  });

  it('the simulated plan only exists in development', () => {
    useSubscriptionStore.getState().setDevPlan('pro');
    expect(useSubscriptionStore.getState().devPlan).toBe(__DEV__ ? 'pro' : null);
    expect(currentPlan(useSubscriptionStore.getState())).toBe(__DEV__ ? 'pro' : 'free');
  });
});
