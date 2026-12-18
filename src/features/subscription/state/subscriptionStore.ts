import { create } from 'zustand';

import { fetchOwnEntitlement } from '../data/entitlementRemote';
import { activePlan, canUse, type Entitlement, type Plan, type ProFeature } from '../domain/plans';

interface SubscriptionState {
  entitlement: Entitlement | null;
  loaded: boolean;
  /**
   * Development only (never in a release build): pretend to be Pro/Free to try the gates.
   * Always shown on screen as simulated.
   */
  devPlan: Plan | null;
  refresh: () => Promise<void>;
  setDevPlan: (plan: Plan | null) => void;
}

let fetcher: () => Promise<Entitlement | null> = fetchOwnEntitlement;
/** Test seam. */
export function setEntitlementFetcher(f: () => Promise<Entitlement | null>): void {
  fetcher = f;
}

export const useSubscriptionStore = create<SubscriptionState>()((set) => ({
  entitlement: null,
  loaded: false,
  devPlan: null,
  refresh: async () => {
    const entitlement = await fetcher().catch(() => null);
    set({ entitlement, loaded: true });
  },
  setDevPlan: (plan) => set({ devPlan: __DEV__ ? plan : null }),
}));

/** The plan in effect now: the server entitlement, or the simulated one in development. */
export function currentPlan(state: Pick<SubscriptionState, 'entitlement' | 'devPlan'>, nowIso = new Date().toISOString()): Plan {
  if (__DEV__ && state.devPlan) return state.devPlan;
  return activePlan(state.entitlement, nowIso);
}

export function usePlan(): Plan {
  return useSubscriptionStore((s) => currentPlan(s));
}

export function useCanUse(feature: ProFeature): boolean {
  return canUse(feature, usePlan());
}
