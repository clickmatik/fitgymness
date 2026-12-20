/**
 * Test-only PostgREST client for the `npm run test:api` suites: signs a short-lived JWT for a
 * user id with the throwaway secret and talks HTTP through node:http (jest-expo mocks fetch).
 */
import { PostgrestClient } from '@supabase/postgrest-js';
import type { SupabaseClient } from '@supabase/supabase-js';

export const API_URL = process.env.API_URL;
const SECRET = process.env.API_JWT_SECRET ?? '';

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

export const clientFor = (sub: string) =>
  new PostgrestClient(API_URL as string, { headers: { Authorization: `Bearer ${jwt(sub)}` }, fetch: nodeFetch as typeof fetch }) as unknown as Pick<SupabaseClient, 'from' | 'rpc'>;

