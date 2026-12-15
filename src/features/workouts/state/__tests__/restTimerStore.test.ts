// jest.mock calls are hoisted above these imports by babel-jest.
import { useSettingsStore } from '@/features/settings/settingsStore';

import type { AlertPermission, RestNotifier } from '../../data/restNotifier';
import { setRestTimerDeps, useRestTimerStore } from '../restTimerStore';

jest.mock('@/lib/kvStorage', () => {
  const mem = new Map<string, string>();
  return {
    syncKvStorage: {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    },
  };
});
jest.mock('expo-notifications', () => ({}));

function fakeNotifier(initial: AlertPermission, onRequest: AlertPermission = 'granted') {
  const calls: string[] = [];
  let permission = initial;
  let suppress: () => boolean = () => false;
  const n: RestNotifier = {
    configure: async (o) => {
      suppress = o.suppressInForeground;
      calls.push('configure');
    },
    getPermission: async () => permission,
    requestPermission: async () => {
      calls.push('request');
      permission = onRequest;
      return permission;
    },
    schedule: async (delay, content) => {
      calls.push(`schedule:${delay}:${content.title}`);
    },
    cancel: async () => {
      calls.push('cancel');
    },
  };
  return { n, calls, suppress: () => suppress() };
}

let clock = 1_000_000;
beforeEach(() => {
  clock = 1_000_000;
  useRestTimerStore.setState({ endsAt: null, sessionId: null, visible: false, permission: null });
  useSettingsStore.setState({ restAlertsEnabled: true, language: 'es' });
});

describe('restTimerStore', () => {
  it('asks permission on first rest, then schedules one alert with the rest length', async () => {
    const f = fakeNotifier('undetermined');
    setRestTimerDeps({ notifier: f.n, now: () => clock });
    await useRestTimerStore.getState().start('s1', 90);
    expect(f.calls).toEqual(['configure', 'request', expect.stringMatching(/^schedule:90:/)]);
    expect(useRestTimerStore.getState()).toMatchObject({ endsAt: clock + 90_000, sessionId: 's1', permission: 'granted' });
  });

  it('reschedules on +15 s and cancels on stop', async () => {
    const f = fakeNotifier('granted');
    setRestTimerDeps({ notifier: f.n, now: () => clock });
    await useRestTimerStore.getState().start('s1', 60);
    clock += 10_000;
    await useRestTimerStore.getState().extend();
    await useRestTimerStore.getState().stop();
    expect(f.calls.filter((c) => c !== 'configure').map((c) => c.split(':').slice(0, 2).join(':'))).toEqual([
      'schedule:60',
      'schedule:65',
      'cancel',
    ]);
    expect(useRestTimerStore.getState().endsAt).toBeNull();
  });

  it('never schedules when permission is denied, and does not re-ask', async () => {
    const f = fakeNotifier('denied');
    setRestTimerDeps({ notifier: f.n, now: () => clock });
    await useRestTimerStore.getState().start('s1', 60);
    expect(f.calls).not.toContain('request');
    expect(f.calls.some((c) => c.startsWith('schedule'))).toBe(false);
    expect(useRestTimerStore.getState().permission).toBe('denied');
  });

  it('respects the setting: disabled cancels, enabling asks and schedules the running rest', async () => {
    const f = fakeNotifier('undetermined');
    setRestTimerDeps({ notifier: f.n, now: () => clock });
    useSettingsStore.setState({ restAlertsEnabled: false });
    await useRestTimerStore.getState().start('s1', 120);
    expect(f.calls).toEqual(['configure', 'cancel']);
    useSettingsStore.setState({ restAlertsEnabled: true });
    clock += 20_000;
    await expect(useRestTimerStore.getState().applySetting(true)).resolves.toBe('granted');
    expect(f.calls.slice(2)).toEqual(['request', expect.stringMatching(/^schedule:100:/)]);
  });

  it('silences the foreground banner only while the countdown is visible', async () => {
    const f = fakeNotifier('granted');
    setRestTimerDeps({ notifier: f.n, now: () => clock });
    await useRestTimerStore.getState().start('s1', 30);
    expect(f.suppress()).toBe(false);
    useRestTimerStore.getState().setVisible(true);
    expect(f.suppress()).toBe(true);
  });

  it('does not schedule a rest that is already over', async () => {
    const f = fakeNotifier('granted');
    setRestTimerDeps({ notifier: f.n, now: () => clock });
    useRestTimerStore.setState({ endsAt: clock + 500, sessionId: 's1' });
    await useRestTimerStore.getState().extend(); // +15 s from end → schedules
    useRestTimerStore.setState({ endsAt: clock + 200 });
    await useRestTimerStore.getState().applySetting(true);
    expect(f.calls.filter((c) => c !== 'configure')).toEqual([expect.stringMatching(/^schedule:16:/), 'cancel']);
  });
});
