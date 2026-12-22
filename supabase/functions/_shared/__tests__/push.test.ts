import { buildMessages, chunk, deadTokens, isPushTable } from '../push';

const T = 'ExponentPushToken[abcdefghij0123]';

describe('buildMessages', () => {
  it('formats each kind in the recipient language with only the display name', () => {
    const msgs = buildMessages([
      { token: T, kind: 'friend_request', language: 'es', actor_name: 'Alice' },
      { token: T, kind: 'support', language: 'en', actor_name: '@bob' },
      { token: T, kind: 'rivalry', language: 'es', actor_name: '  ' },
    ]);
    expect(msgs).toEqual([
      { to: T, title: 'Nueva solicitud de amistad', body: 'Alice te ha enviado una solicitud de amistad.', sound: 'default', data: { kind: 'friend_request', url: '/social' } },
      { to: T, title: 'Cheers!', body: '@bob cheered you on.', sound: 'default', data: { kind: 'support', url: '/social' } },
      { to: T, title: 'Pique amistoso', body: 'Un amigo te ha picado. Abre Amigos para verlo.', sound: 'default', data: { kind: 'rivalry', url: '/social' } },
    ]);
  });

  it('skips malformed rows and caps long names', () => {
    expect(buildMessages([{ token: 1, kind: 'support' }, { token: T, kind: 'weird' }])).toEqual([]);
    expect(buildMessages([{ token: T, kind: 'friend_accepted', language: 'xx', actor_name: 'x'.repeat(80) }])[0]!.body).toBe(`${'x'.repeat(40)} ha aceptado tu solicitud. Ya sois amigos.`);
  });
});

describe('chunk / deadTokens / isPushTable', () => {
  it('splits in batches of 100', () => {
    expect(chunk(Array.from({ length: 250 }, (_, i) => i)).map((c) => c.length)).toEqual([100, 100, 50]);
  });
  it('finds tokens Expo says are gone', () => {
    const batch = buildMessages([
      { token: 'ExponentPushToken[aaaaaaaaaaaa]', kind: 'support', language: 'es', actor_name: 'A' },
      { token: 'ExponentPushToken[bbbbbbbbbbbb]', kind: 'support', language: 'es', actor_name: 'A' },
    ]);
    const res = { data: [{ status: 'ok', id: '1' }, { status: 'error', details: { error: 'DeviceNotRegistered' } }] };
    expect(deadTokens(batch, res)).toEqual(['ExponentPushToken[bbbbbbbbbbbb]']);
    expect(deadTokens(batch, null)).toEqual([]);
  });
  it('accepts only the social tables', () => {
    expect(['friendships', 'supports', 'rivalry_events', 'reports'].map(isPushTable)).toEqual([true, true, true, false]);
  });
});
