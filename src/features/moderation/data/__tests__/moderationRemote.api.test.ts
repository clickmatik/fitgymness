/**
 * @jest-environment node
 *
 * Report moderation against a real PostgREST + PostgreSQL with our migrations and RLS.
 * Skipped unless run through `npm run test:api` (which makes ERIN a test admin).
 */
import { workoutShare } from '@/features/social/domain/social';
import * as social from '@/features/social/data/socialRemote';
import { API_URL, clientFor } from '@/test/postgrestClient';

import * as remote from '../moderationRemote';

const CAROL = '33333333-3333-3333-3333-333333333333';
const DAVE = '44444444-4444-4444-4444-444444444444';
const ERIN = '55555555-5555-5555-5555-555555555555'; // admin
const FRANK = '66666666-6666-6666-6666-666666666666';

const d = API_URL ? describe : describe.skip;

const share = (id: string) =>
  workoutShare({ sessionId: id, name: 'Torso', startedAt: new Date().toISOString(), durationSeconds: 2400, exercises: 3, sets: 9 });

d('moderation against PostgREST + RLS', () => {
  it('auto-hide at 3 reporters, dismiss, hide, suspend; admin-only', async () => {
    const carol = clientFor(CAROL);
    const dave = clientFor(DAVE);
    const erin = clientFor(ERIN);
    const frank = clientFor(FRANK);
    const users: [typeof carol, string, string][] = [[carol, CAROL, 'carol_m'], [dave, DAVE, 'dave_m'], [erin, ERIN, 'erin_m'], [frank, FRANK, 'frank_m']];
    for (const [c, id, handle] of users) {
      await social.saveMyProfile(c, id, { handle, displayName: handle, shareActivity: true, rivalryOptIn: false }, false);
    }
    for (const [c] of users.slice(1)) expect(await social.sendFriendRequest(c, 'carol_m')).toBe('sent');
    for (const conn of await social.fetchConnections(carol)) await social.respondFriendRequest(carol, conn.friendshipId, true);

    // Only admins: the app hides the screen, the server refuses the calls.
    expect(await remote.fetchIsAdmin(dave)).toBe(false);
    expect(await remote.fetchIsAdmin(erin)).toBe(true);
    await expect(remote.fetchOpenReports(dave)).rejects.toThrow('42501');

    expect(await social.shareActivity(carol, share('m1'))).toBe('shared');
    const post = (await social.fetchFeed(dave))[0]!;
    const carolReports = async () => (await remote.fetchOpenReports(erin)).filter((r) => r.reportedUserId === CAROL);

    // Two reports: still visible. The third different person hides it until review.
    expect(await social.reportUser(dave, CAROL, post.eventId, 'spam', '')).toBe(true);
    expect(await social.reportUser(frank, CAROL, post.eventId, 'spam', '')).toBe(true);
    expect(await social.fetchFeed(dave)).toHaveLength(1);
    expect(await social.reportUser(erin, CAROL, post.eventId, 'inappropriate', 'prueba')).toBe(true);
    expect(await social.fetchFeed(dave)).toHaveLength(0);
    expect(await social.fetchFeed(carol)).toHaveLength(1); // the author still sees their own post
    const open = await carolReports();
    expect(open).toHaveLength(3);
    expect(open[0]).toMatchObject({ reportedHandle: 'carol_m', eventId: post.eventId, eventKind: 'workout', eventHidden: true, eventReporters: 3, suspended: false });

    // Dismiss: closes every report on the post and shows it again.
    expect(await remote.moderate(erin, open[0]!.reportId, 'dismiss')).toBe(true);
    expect(await carolReports()).toHaveLength(0);
    expect(await social.fetchFeed(dave)).toHaveLength(1);

    // Hide: an admin removes the post for good.
    await social.reportUser(dave, CAROL, post.eventId, 'harassment', '');
    expect(await remote.moderate(dave, (await carolReports())[0]!.reportId, 'hide').catch((e: Error) => e.message)).toMatch('42501');
    expect(await remote.moderate(erin, (await carolReports())[0]!.reportId, 'hide')).toBe(true);
    expect(await social.fetchFeed(dave)).toHaveLength(0);

    // Suspend: Carol is out of Friends, even after re-creating her profile.
    expect(await social.shareActivity(carol, share('m2'))).toBe('shared');
    await social.reportUser(frank, CAROL, (await social.fetchFeed(frank))[0]!.eventId, 'harassment', '');
    expect(await remote.moderate(erin, (await carolReports())[0]!.reportId, 'suspend')).toBe(true);
    expect(await social.fetchFeed(dave)).toHaveLength(0);
    expect(await social.shareActivity(carol, share('m3'))).toBe('suspended');
    await social.deleteMyProfile(carol, CAROL);
    await social.saveMyProfile(carol, CAROL, { handle: 'carol_m', displayName: 'Carol', shareActivity: true, rivalryOptIn: false }, false);
    expect(await social.sendFriendRequest(carol, 'dave_m')).toBe('suspended');
    expect(await social.sendFriendRequest(dave, 'carol_m')).toBe('not_found');
    expect((await remote.fetchOpenReports(erin)).filter((r) => r.reportedUserId === CAROL)).toEqual([]);

    for (const [c, id] of users) await social.deleteMyProfile(c, id);
  });
});
