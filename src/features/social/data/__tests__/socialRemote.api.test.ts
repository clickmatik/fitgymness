/**
 * @jest-environment node
 *
 * Social functions against a real PostgREST + PostgreSQL with our migrations and RLS
 * (the same calls the app makes). Skipped unless run through `npm run test:api`.
 */
import { PostgrestClient } from '@supabase/postgrest-js';
import type { SupabaseClient } from '@supabase/supabase-js';

import { workoutShare } from '../../domain/social';
import { fetchServerRecords } from '@/features/privacy/data/serverRecords';

import * as remote from '../socialRemote';

const API_URL = process.env.API_URL;
const SECRET = process.env.API_JWT_SECRET ?? '';
const ALICE = '11111111-1111-1111-1111-111111111111';
const BOB = '22222222-2222-2222-2222-222222222222';

// Minimal Node typings: the app's tsconfig deliberately has no @types/node.
interface NodeBuf { toString(encoding: string): string }
interface IncomingMessage { statusCode?: number; statusMessage?: string; headers: Record<string, string | string[] | undefined>; on(ev: 'data' | 'end', cb: (chunk: NodeBuf) => void): void }
interface ClientRequest { on(ev: 'error', cb: (e: Error) => void): void; write(body: string): void; end(): void }
const builtin = (process as unknown as { getBuiltinModule: (id: string) => unknown }).getBuiltinModule;
const Buf = (globalThis as unknown as { Buffer: { from(s: string): NodeBuf; concat(list: NodeBuf[]): NodeBuf } }).Buffer;
const { createHmac } = builtin('node:crypto') as { createHmac(alg: string, key: string): { update(s: string): { digest(enc: string): string } } };
const http = builtin('node:http') as {
  request(url: string, opts: { method: string; headers: Record<string, string> }, cb: (res: IncomingMessage) => void): ClientRequest;
};

const b64 = (o: object) => Buf.from(JSON.stringify(o)).toString('base64url');
function jwt(sub: string): string {
  const head = b64({ alg: 'HS256', typ: 'JWT' });
  const body = b64({ sub, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 600 });
  const sig = createHmac('sha256', SECRET).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}
/**
 * jest-expo replaces global fetch with a mock, so the test talks HTTP through
 * node:http directly (only what postgrest-js uses of a Response).
 */
const nodeFetch = (input: RequestInfo | URL, init: RequestInit = {}) =>
  new Promise<Response>((resolve, reject) => {
    const headers: Record<string, string> = {};
    new Headers(init.headers).forEach((v, k) => (headers[k] = v));
    const req = http.request(String(input), { method: init.method ?? 'GET', headers }, (res) => {
      const chunks: NodeBuf[] = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const body = Buf.concat(chunks).toString('utf8');
        const status = res.statusCode ?? 0;
        resolve({
          ok: status >= 200 && status < 300,
          status,
          statusText: res.statusMessage ?? '',
          headers: { get: (k: string) => (res.headers[k.toLowerCase()] as string | undefined) ?? null },
          text: async () => body,
          json: async () => JSON.parse(body),
        } as unknown as Response);
      });
    });
    req.on('error', reject);
    if (init.body != null) req.write(String(init.body));
    req.end();
  });

const clientFor = (sub: string) =>
  new PostgrestClient(API_URL as string, { headers: { Authorization: `Bearer ${jwt(sub)}` }, fetch: nodeFetch as typeof fetch }) as unknown as Pick<SupabaseClient, 'from' | 'rpc'>;

const d = API_URL ? describe : describe.skip;

d('social against PostgREST + RLS', () => {
  it('profile, friend request, share, support, report, block', async () => {
    const alice = clientFor(ALICE);
    const bob = clientFor(BOB);

    expect(await remote.fetchMyProfile(alice, ALICE)).toBeNull();
    expect(await remote.sendFriendRequest(alice, 'bob_api')).toBe('no_profile');
    await remote.saveMyProfile(alice, ALICE, { handle: 'alice_api', displayName: 'Alice', shareActivity: false }, false);
    await remote.saveMyProfile(bob, BOB, { handle: 'bob_api', displayName: 'Bob', shareActivity: true }, false);
    await expect(remote.saveMyProfile(bob, BOB, { handle: 'alice_api', displayName: 'Bob', shareActivity: true }, true)).rejects.toMatchObject({ pgCode: '23505' });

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
});
