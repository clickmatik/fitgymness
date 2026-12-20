/**
 * @jest-environment node
 *
 * Social functions against a real PostgREST + PostgreSQL with our migrations and RLS
 * (the same calls the app makes). Skipped unless run through `npm run test:api`.
 */
import { recordShares, workoutShare } from '../../domain/social';
import { fetchServerRecords } from '@/features/privacy/data/serverRecords';
import { API_URL, clientFor } from '@/test/postgrestClient';

import * as remote from '../socialRemote';

const ALICE = '11111111-1111-1111-1111-111111111111';
const BOB = '22222222-2222-2222-2222-222222222222';

const d = API_URL ? describe : describe.skip;

d('social against PostgREST + RLS', () => {
  it('profile, friend request, share, support, report, block', async () => {
    const alice = clientFor(ALICE);
    const bob = clientFor(BOB);

    expect(await remote.fetchMyProfile(alice, ALICE)).toBeNull();
    expect(await remote.sendFriendRequest(alice, 'bob_api')).toBe('no_profile');
    await remote.saveMyProfile(alice, ALICE, { handle: 'alice_api', displayName: 'Alice', shareActivity: false, rivalryOptIn: false }, false);
    await remote.saveMyProfile(bob, BOB, { handle: 'bob_api', displayName: 'Bob', shareActivity: true, rivalryOptIn: false }, false);
    await expect(remote.saveMyProfile(bob, BOB, { handle: 'alice_api', displayName: 'Bob', shareActivity: true, rivalryOptIn: false }, true)).rejects.toMatchObject({ pgCode: '23505' });

    expect(await remote.sendFriendRequest(alice, '@BOB_api')).toBe('sent');
    const incoming = (await remote.fetchConnections(bob)).find((c) => c.state === 'incoming');
    expect(incoming).toMatchObject({ handle: 'alice_api', displayName: 'Alice', userId: ALICE });
    expect(await remote.respondFriendRequest(bob, incoming!.friendshipId, true)).toBe(true);
    expect((await remote.fetchConnections(alice)).map((c) => c.state)).toEqual(['friend']);

    const req = workoutShare({ sessionId: 'api-1', name: 'Pierna', startedAt: new Date().toISOString(), durationSeconds: 3000, exercises: 4, sets: 16 });
    expect(await remote.shareActivity(alice, req)).toBe('sharing_off');
    expect(await remote.shareActivity(bob, req)).toBe('shared');
    expect(await remote.shareActivity(bob, req)).toBe('duplicate');

    const feed = await remote.fetchFeed(alice);
    expect(feed).toHaveLength(1);
    expect(feed[0]).toMatchObject({ kind: 'workout', handle: 'bob_api', payload: { name: 'Pierna', sets: 16 }, supportCount: 0, mine: false });
    await remote.setSupport(alice, feed[0]!.eventId, true);
    await remote.setSupport(alice, feed[0]!.eventId, true);
    expect((await remote.fetchFeed(bob))[0]).toMatchObject({ supportCount: 1, mine: true });

    const exported = await fetchServerRecords(bob, null);
    expect(exported.status === 'included' && exported.social).toMatchObject({
      profile: { handle: 'bob_api', share_activity: true },
      connections: [{ handle: 'alice_api', state: 'friend' }],
      posts: [{ kind: 'workout', payload: { name: 'Pierna', sets: 16 } }],
      supportsGiven: [],
    });
    const aliceExport = await fetchServerRecords(alice, null);
    expect(aliceExport.status === 'included' && aliceExport.social?.supportsGiven).toHaveLength(1);

    expect(await remote.reportUser(alice, BOB, feed[0]!.eventId, 'spam', 'prueba')).toBe(true);
    await remote.blockUser(alice, BOB);
    expect(await remote.fetchFeed(alice)).toHaveLength(0);
    expect(await remote.fetchConnections(bob)).toHaveLength(0);
    expect((await remote.fetchBlocked(alice)).map((b) => b.handle)).toEqual(['bob_api']);
    expect(await remote.sendFriendRequest(bob, 'alice_api')).toBe('not_found');
    await remote.unblockUser(alice, BOB);
    expect(await remote.fetchBlocked(alice)).toHaveLength(0);

    await remote.deleteMyProfile(bob, BOB);
    expect(await remote.fetchMyProfile(bob, BOB)).toBeNull();
    await remote.deleteMyProfile(alice, ALICE);
  });

  it('friendly rivalry: opt-in, server-checked records, seen, mute', async () => {
    const alice = clientFor(ALICE);
    const bob = clientFor(BOB);
    await remote.saveMyProfile(alice, ALICE, { handle: 'alice_r', displayName: 'Alice', shareActivity: true, rivalryOptIn: true }, false);
    await remote.saveMyProfile(bob, BOB, { handle: 'bob_r', displayName: 'Bob', shareActivity: true, rivalryOptIn: false }, false);
    expect(await remote.sendFriendRequest(alice, 'bob_r')).toBe('sent');
    expect(await remote.sendFriendRequest(bob, 'alice_r')).toBe('accepted');
    const now = new Date().toISOString();
    for (const r of recordShares({ sessionId: 'ra', startedAt: now, records: [{ exerciseId: 'barbell_bench_press', sets: [{ weightKg: 80, reps: 5, counted: true }] }] })) await remote.shareActivity(alice, r);
    for (const r of recordShares({ sessionId: 'rb', startedAt: now, records: [{ exerciseId: 'barbell_bench_press', sets: [{ weightKg: 75, reps: 5, counted: true }] }] })) await remote.shareActivity(bob, r);

    expect(await remote.fetchRivalryTargets(alice)).toEqual([]);
    expect(await remote.sendRivalry(alice, BOB, 'barbell_bench_press', 'p1')).toBe('not_allowed');
    await remote.saveMyProfile(bob, BOB, { handle: 'bob_r', displayName: 'Bob', shareActivity: true, rivalryOptIn: true }, true);
    expect(await remote.fetchRivalryTargets(alice)).toEqual([BOB]);
    expect(await remote.sendRivalry(bob, ALICE, 'barbell_bench_press', 'p1')).toBe('not_comparable');
    expect(await remote.sendRivalry(alice, BOB, 'barbell_bench_press', 'p4')).toBe('sent');
    expect(await remote.sendRivalry(alice, BOB, 'barbell_bench_press', 'p4')).toBe('limit');

    const got = await remote.fetchRivalries(bob);
    expect(got).toEqual([expect.objectContaining({ direction: 'received', userId: ALICE, handle: 'alice_r', exerciseId: 'barbell_bench_press', senderWeightKg: 80, senderReps: 5, recipientWeightKg: 75, recipientReps: 5, phraseId: 'p4', seen: false })]);
    expect((await remote.fetchRivalries(alice))[0]).toMatchObject({ direction: 'sent', userId: BOB });
    await remote.markRivalriesSeen(bob);
    expect((await remote.fetchRivalries(bob))[0]?.seen).toBe(true);
    await remote.muteRivalry(bob, ALICE, true);
    expect(await remote.fetchRivalries(bob)).toEqual([]);
    expect((await remote.fetchRivalryMuted(bob)).map((m) => m.handle)).toEqual(['alice_r']);
    await remote.muteRivalry(bob, ALICE, false);
    expect(await remote.fetchRivalryMuted(bob)).toEqual([]);

    const exported = await fetchServerRecords(bob, null);
    expect(exported.status === 'included' && exported.social).toMatchObject({ rivalryOptIn: true, rivalries: [{ direction: 'received', handle: 'alice_r', phrase_id: 'p4', sender_weight_kg: 80 }], rivalryMuted: [] });

    await remote.removeFriend(alice, BOB);
    await remote.deleteMyProfile(alice, ALICE);
    await remote.deleteMyProfile(bob, BOB);
  });
});
