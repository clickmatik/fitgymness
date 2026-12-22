/**
 * @jest-environment node
 *
 * Friends push preferences and device registration against a real PostgREST + PostgreSQL with
 * our migrations and RLS. Skipped unless run through `npm run test:api`.
 */
import { fetchServerRecords } from '@/features/privacy/data/serverRecords';
import { API_URL, clientFor } from '@/test/postgrestClient';

import * as remote from '../pushRemote';

const GINA = '77777777-7777-7777-7777-777777777777';
const TOKEN = 'ExponentPushToken[gina0123456789abcdef]';
const d = API_URL ? describe : describe.skip;

d('push preferences against PostgREST + RLS', () => {
  it('defaults, saves, registers a device and exports both', async () => {
    const gina = clientFor(GINA);
    expect(await remote.fetchNotificationSettings(gina, GINA)).toEqual({ friendRequests: true, supports: true, rivalry: true });
    await remote.saveNotificationSettings(gina, GINA, { friendRequests: false, supports: true, rivalry: true });
    await remote.saveNotificationSettings(gina, GINA, { friendRequests: false, supports: true, rivalry: false });
    expect(await remote.fetchNotificationSettings(gina, GINA)).toEqual({ friendRequests: false, supports: true, rivalry: false });

    expect(await remote.registerPushToken(gina, 'nope', 'ios')).toBe(false);
    expect(await remote.registerPushToken(gina, TOKEN, 'ios')).toBe(true);
    const exported = await fetchServerRecords(gina, null);
    expect(exported.status === 'included' && exported.social).toMatchObject({
      notifications: { friend_requests: false, supports: true, rivalry: false },
      pushDevices: [{ platform: 'ios' }],
    });
    expect(JSON.stringify(exported)).not.toContain(TOKEN);

    await remote.unregisterPushToken(gina, TOKEN);
    const after = await fetchServerRecords(gina, null);
    expect(after.status === 'included' && after.social?.pushDevices).toEqual([]);
  });
});
