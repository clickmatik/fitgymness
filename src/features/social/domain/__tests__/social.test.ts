import {
  achievementShare,
  asRequestResult,
  asShareResult,
  groupConnections,
  handleError,
  normalizeHandle,
  newSupports,
  personName,
  readPayload,
  rivalryBand,
  rivalryChances,
  unseenRivalries,
  recordShares,
  seenFromFeed,
  suggestHandle,
  toggleSupport,
  workoutShare,
  type Connection,
  type FeedItem,
} from '../social';

describe('handles', () => {
  it('normalizes what the user typed', () => {
    expect(normalizeHandle('  @Borja_Fit ')).toBe('borja_fit');
  });
  it('validates length and characters', () => {
    expect(handleError('ab')).toBe('tooShort');
    expect(handleError('a'.repeat(21))).toBe('tooLong');
    expect(handleError('borja-fit')).toBe('chars');
    expect(handleError('borjá')).toBe('chars');
    expect(handleError('borja_fit_99')).toBeNull();
  });
  it('suggests a valid handle from a name', () => {
    expect(suggestHandle('Borja G.')).toBe('borja_g');
    expect(suggestHandle('Ñandú Peña')).toBe('nandu_pena');
    expect(suggestHandle('é')).toBe('');
    expect(handleError(suggestHandle('A really very long display name here'))).toBeNull();
  });
});

describe('connections', () => {
  const c = (id: string, state: Connection['state'], displayName = '', handle = id): Connection => ({ friendshipId: `f${id}`, userId: id, handle, displayName, state, since: '2026-12-19T10:00:00Z' });
  it('groups and sorts friends by name', () => {
    const g = groupConnections([c('z', 'friend', 'Zoe'), c('i', 'incoming'), c('a', 'friend', 'Ana'), c('o', 'outgoing')]);
    expect(g.friends.map((x) => x.userId)).toEqual(['a', 'z']);
    expect(g.incoming).toHaveLength(1);
    expect(g.outgoing).toHaveLength(1);
  });
  it('falls back to the handle', () => {
    expect(personName({ displayName: ' ', handle: 'ana' })).toBe('@ana');
    expect(personName({ displayName: 'Ana', handle: 'ana' })).toBe('Ana');
  });
});

describe('sharing payloads', () => {
  it('shares a workout without any body data', () => {
    const s = workoutShare({ sessionId: 's1', name: ' Pierna ', startedAt: '2026-12-19T10:00:00Z', durationSeconds: 3010, exercises: 5, sets: 18 });
    expect(s).toEqual({ sourceKey: 'workout:s1', kind: 'workout', occurredAt: '2026-12-19T10:00:00Z', payload: { name: 'Pierna', durationMin: 50, exercises: 5, sets: 18 } });
    expect(Object.keys(s.payload).sort()).toEqual(['durationMin', 'exercises', 'name', 'sets']);
  });
  it('drops an unknown or under-a-minute duration', () => {
    expect(workoutShare({ sessionId: 's', name: 'A', startedAt: 'x', durationSeconds: null, exercises: 1, sets: 1 }).payload).not.toHaveProperty('durationMin');
    expect(workoutShare({ sessionId: 's', name: 'A', startedAt: 'x', durationSeconds: 40, exercises: 1, sets: 1 }).payload).not.toHaveProperty('durationMin');
  });
  it('shares an achievement once per id', () => {
    expect(achievementShare({ achievementId: 'workouts_10', unlockedOn: '2026-12-19' })).toEqual({
      sourceKey: 'achievement:workouts_10',
      kind: 'achievement',
      occurredAt: '2026-12-19T12:00:00.000Z',
      payload: { achievementId: 'workouts_10' },
    });
  });
  it('reads feed payloads defensively', () => {
    expect(readPayload('workout', { name: 'Push', sets: 10, bodyweightKg: 80 })).toEqual({ name: 'Push', durationMin: undefined, exercises: undefined, sets: 10 });
    expect(readPayload('workout', { sets: 1 })).toBeNull();
    expect(readPayload('achievement', { achievementId: 'x' })).toEqual({ achievementId: 'x' });
    expect(readPayload('streak', { days: '3' })).toBeNull();
    expect(readPayload('bodyweight', { kg: 80 })).toBeNull();
    expect(readPayload('workout', null)).toBeNull();
  });
});

describe('support toggle', () => {
  const item = (over: Partial<FeedItem>): FeedItem => ({
    eventId: 'e1', userId: 'u', handle: 'h', displayName: '', kind: 'workout', payload: { name: 'A' }, occurredAt: '', supportCount: 2, supportedByMe: false, mine: false, ...over,
  });
  it('adds and removes one support', () => {
    const on = toggleSupport([item({})], 'e1', true);
    expect(on[0]).toMatchObject({ supportCount: 3, supportedByMe: true });
    expect(toggleSupport(on, 'e1', true)[0]?.supportCount).toBe(3);
    expect(toggleSupport(on, 'e1', false)[0]).toMatchObject({ supportCount: 2, supportedByMe: false });
  });
  it('never supports your own event', () => {
    expect(toggleSupport([item({ mine: true })], 'e1', true)[0]?.supportCount).toBe(2);
  });
});

describe('server answers', () => {
  it('accepts only known values', () => {
    expect(asRequestResult('sent')).toBe('sent');
    expect(asRequestResult('weird')).toBeNull();
    expect(asShareResult('duplicate')).toBe('duplicate');
    expect(asShareResult(null)).toBeNull();
  });
});

describe('record posts', () => {
  it('posts the heaviest counted set per record exercise, max 5', () => {
    const sets = [
      { weightKg: 60, reps: 8, counted: true },
      { weightKg: 70, reps: 3, counted: true },
      { weightKg: 70, reps: 5, counted: true },
      { weightKg: 90, reps: 1, counted: false },
    ];
    const out = recordShares({ sessionId: 's1', startedAt: '2026-12-19T10:00:00Z', records: [{ exerciseId: 'bench', sets }, { exerciseId: 'plank', sets: [{ weightKg: null, reps: null, counted: true }] }] });
    expect(out[0]).toEqual({ sourceKey: 'record:s1:bench', kind: 'record', occurredAt: '2026-12-19T10:00:00Z', payload: { exerciseId: 'bench', weightKg: 70, reps: 5 } });
    expect(out[1]?.payload).toEqual({ exerciseId: 'plank' });
    const many = Array.from({ length: 7 }, (_, i) => ({ exerciseId: `e${i}`, sets }));
    expect(recordShares({ sessionId: 's', startedAt: 'x', records: many })).toHaveLength(5);
  });
});

describe('news', () => {
  const own = (eventId: string, supportCount: number, mine = true): FeedItem => ({
    eventId, userId: 'u', handle: 'h', displayName: '', kind: 'workout', payload: { name: 'A' }, occurredAt: '', supportCount, supportedByMe: false, mine,
  });
  it('counts new supports on own posts only', () => {
    const feed = [own('a', 3), own('b', 1), own('c', 9, false)];
    expect(newSupports(feed, {})).toBe(4);
    expect(newSupports(feed, { a: 2 })).toBe(2);
    expect(newSupports(feed, seenFromFeed(feed))).toBe(0);
    expect(newSupports([own('a', 1)], { a: 3 })).toBe(0);
  });
});

describe('friendly rivalry', () => {
  const rec = (eventId: string, userId: string, mine: boolean, exerciseId: string, weightKg: number | undefined, reps: number | undefined): FeedItem => ({
    eventId, userId, handle: userId, displayName: '', kind: 'record', payload: { exerciseId, weightKg, reps }, occurredAt: '', supportCount: 0, supportedByMe: false, mine,
  });
  it('bands reps like the server', () => {
    expect([1, 5, 6, 12, 13, 30, 31, 0].map(rivalryBand)).toEqual([1, 1, 2, 2, 3, 3, null, null]);
    expect(rivalryBand(undefined)).toBeNull();
  });
  it('offers a tease only where my posted record beats a friend in the same exercise and band', () => {
    const feed = [
      rec('m1', 'me', true, 'bench', 80, 5),
      rec('m2', 'me', true, 'squat', 60, 10),
      rec('f1', 'bob', false, 'bench', 75, 5),
      rec('f2', 'bob', false, 'bench', 85, 3),
      rec('f3', 'bob', false, 'squat', 100, 3),
      rec('f4', 'ana', false, 'bench', 50, 5),
      rec('f5', 'bob', false, 'curl', 20, 10),
      rec('f6', 'bob', false, 'bench', undefined, 5),
    ];
    expect([...rivalryChances(feed, new Set(['bob']))]).toEqual(['f1']);
    expect(rivalryChances(feed, new Set()).size).toBe(0);
  });
  it('counts unseen received teases', () => {
    const base = { userId: 'u', handle: 'h', displayName: '', exerciseId: 'bench', senderWeightKg: 1, senderReps: 1, recipientWeightKg: 1, recipientReps: 1, phraseId: 'p1', createdAt: '' };
    expect(unseenRivalries([{ ...base, id: '1', direction: 'received', seen: false }, { ...base, id: '2', direction: 'received', seen: true }, { ...base, id: '3', direction: 'sent', seen: false }])).toBe(1);
  });
});
