import { router } from 'expo-router';

import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { recordCloudConsent, useSyncStore } from '@/features/sync/state/syncStore';

/** After a successful sign-in: record consent, start sync (restores data) and close the auth flow. */
export function useFinishSignIn() {
  const setCloudConsent = useProfileStore((s) => s.setCloudConsent);
  const syncNow = useSyncStore((s) => s.syncNow);
  return async (opts: { dismissAll?: boolean } = {}) => {
    setCloudConsent(true);
    await recordCloudConsent().catch(() => undefined);
    void syncNow();
    if (opts.dismissAll && router.canDismiss()) router.dismissAll();
    else if (router.canGoBack()) router.back();
    else router.replace('/');
  };
}
