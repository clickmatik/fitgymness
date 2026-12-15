import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import i18n from '@/i18n';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { syncKvStorage } from '@/lib/kvStorage';

import { expoRestNotifier, type AlertPermission, type RestNotifier } from '../data/restNotifier';
import { extendRest, NO_REST, notificationDelaySeconds, startRest, type RestState } from '../domain/restTimer';

let notifier: RestNotifier = expoRestNotifier;
let now: () => number = () => Date.now();
/** Test seam: swap the native notifier and clock. */
export function setRestTimerDeps(deps: { notifier?: RestNotifier; now?: () => number }): void {
  if (deps.notifier) notifier = deps.notifier;
  if (deps.now) now = deps.now;
  configured = null;
}

interface RestTimerState extends RestState {
  /** True while the workout screen shows the countdown (foreground alerts are then silenced). */
  visible: boolean;
  permission: AlertPermission | null;
  start: (sessionId: string, seconds: number) => Promise<void>;
  extend: () => Promise<void>;
  stop: () => Promise<void>;
  setVisible: (visible: boolean) => void;
  /** Re-applies the alert after the setting changes. Asks for permission when turning it on. */
  applySetting: (enabled: boolean) => Promise<AlertPermission>;
  refreshPermission: () => Promise<AlertPermission>;
}

let configured: Promise<void> | null = null;
function ensureConfigured(): Promise<void> {
  if (!configured) {
    configured = notifier
      .configure({
        suppressInForeground: () => useRestTimerStore.getState().visible,
        channelName: i18n.t('workout.restAlertChannel'),
      })
      .catch(() => undefined);
  }
  return configured;
}

/** Serialises notification calls so the last state always wins. */
let queue: Promise<unknown> = Promise.resolve();
function enqueue(task: () => Promise<void>): Promise<void> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run.catch(() => undefined);
}

async function syncAlert(askIfNeeded: boolean): Promise<void> {
  await ensureConfigured();
  const state = useRestTimerStore.getState();
  const delay = notificationDelaySeconds(state, now());
  const enabled = useSettingsStore.getState().restAlertsEnabled;
  if (!enabled || delay == null) {
    await notifier.cancel();
    return;
  }
  let permission = await notifier.getPermission();
  if (permission === 'undetermined' && askIfNeeded) permission = await notifier.requestPermission();
  useRestTimerStore.setState({ permission });
  if (permission !== 'granted') return;
  await notifier.schedule(delay, {
    title: i18n.t('workout.restAlertTitle'),
    body: i18n.t('workout.restAlertBody'),
    channelName: i18n.t('workout.restAlertChannel'),
  });
}

export const useRestTimerStore = create<RestTimerState>()(
  persist(
    (set, get) => ({
      ...NO_REST,
      visible: false,
      permission: null,
      start: (sessionId, seconds) => {
        set(startRest(sessionId, seconds, now()));
        return enqueue(() => syncAlert(true));
      },
      extend: () => {
        set(extendRest(get(), now()));
        return enqueue(() => syncAlert(false));
      },
      stop: () => {
        set(NO_REST);
        return enqueue(() => syncAlert(false));
      },
      setVisible: (visible) => set({ visible }),
      applySetting: async (enabled) => {
        await enqueue(async () => {
          await ensureConfigured();
          if (enabled) {
            let permission = await notifier.getPermission();
            if (permission === 'undetermined') permission = await notifier.requestPermission();
            set({ permission });
          }
          await syncAlert(false);
        });
        return get().permission ?? 'undetermined';
      },
      refreshPermission: async () => {
        const permission = await notifier.getPermission().catch((): AlertPermission => 'unsupported');
        set({ permission });
        return permission;
      },
    }),
    {
      name: 'fitgymness.rest-timer',
      version: 1,
      storage: createJSONStorage(() => syncKvStorage),
      // Only the running rest survives an app restart; UI flags don't.
      partialize: (s) => ({ endsAt: s.endsAt, sessionId: s.sessionId }),
    },
  ),
);
