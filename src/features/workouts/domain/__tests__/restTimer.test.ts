import {
  activeRestFor,
  extendRest,
  NO_REST,
  notificationDelaySeconds,
  REST_MAX_SECONDS,
  restRemainingSeconds,
  startRest,
} from '../restTimer';

const T0 = 1_000_000;

describe('rest timer domain', () => {
  it('starts with clamped seconds', () => {
    expect(startRest('s', 90, T0)).toEqual({ endsAt: T0 + 90_000, sessionId: 's' });
    expect(startRest('s', 0, T0).endsAt).toBe(T0 + 5_000);
    expect(startRest('s', Number.NaN, T0).endsAt).toBe(T0 + 5_000);
    expect(startRest('s', 99_999, T0).endsAt).toBe(T0 + REST_MAX_SECONDS * 1000);
  });

  it('extends from the end, or from now if already over, never past the cap', () => {
    const r = startRest('s', 60, T0);
    expect(extendRest(r, T0 + 10_000).endsAt).toBe(T0 + 75_000);
    expect(extendRest(r, T0 + 70_000).endsAt).toBe(T0 + 85_000);
    expect(extendRest(NO_REST, T0)).toBe(NO_REST);
    const long = startRest('s', REST_MAX_SECONDS, T0);
    expect(extendRest(long, T0).endsAt).toBe(T0 + REST_MAX_SECONDS * 1000);
  });

  it('computes remaining seconds rounding up', () => {
    const r = startRest('s', 60, T0);
    expect(restRemainingSeconds(r, T0 + 100)).toBe(60);
    expect(restRemainingSeconds(r, T0 + 59_001)).toBe(1);
    expect(restRemainingSeconds(r, T0 + 61_000)).toBe(0);
    expect(restRemainingSeconds(NO_REST, T0)).toBe(0);
  });

  it('only treats a running rest of the same session as active', () => {
    const r = startRest('a', 60, T0);
    expect(activeRestFor(r, 'a', T0 + 1)).toBe(r);
    expect(activeRestFor(r, 'b', T0 + 1)).toBe(NO_REST);
    expect(activeRestFor(r, null, T0 + 1)).toBe(NO_REST);
    expect(activeRestFor(r, 'a', T0 + 60_000)).toBe(NO_REST);
  });

  it('gives a notification delay only when at least a second remains', () => {
    const r = startRest('s', 90, T0);
    expect(notificationDelaySeconds(r, T0)).toBe(90);
    expect(notificationDelaySeconds(r, T0 + 89_400)).toBeNull();
    expect(notificationDelaySeconds(r, T0 + 88_600)).toBe(1);
    expect(notificationDelaySeconds(NO_REST, T0)).toBeNull();
  });
});
