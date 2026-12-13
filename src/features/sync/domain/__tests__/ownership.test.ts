import { decideSync } from '../ownership';

const base = { configured: true, userId: 'u1', localOwnerId: null as string | null, cloudConsent: true };

describe('decideSync', () => {
  it('skips when not configured, signed out or without consent', () => {
    expect(decideSync({ ...base, configured: false })).toEqual({ kind: 'skip', reason: 'notConfigured' });
    expect(decideSync({ ...base, userId: null })).toEqual({ kind: 'skip', reason: 'signedOut' });
    expect(decideSync({ ...base, cloudConsent: false })).toEqual({ kind: 'skip', reason: 'noConsent' });
  });
  it('claims unowned local data for the first account', () => {
    expect(decideSync(base)).toEqual({ kind: 'claimAndPush' });
  });
  it('pushes for the owner and blocks any other account', () => {
    expect(decideSync({ ...base, localOwnerId: 'u1' })).toEqual({ kind: 'push' });
    expect(decideSync({ ...base, localOwnerId: 'u2' })).toEqual({ kind: 'blocked', reason: 'ownerMismatch' });
  });
});
