import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import { Platform } from 'react-native';

/**
 * Local (on-device) notification for the end of a rest period. No push
 * server, no token, nothing leaves the phone. One fixed identifier, so
 * rescheduling replaces the previous alert instead of stacking duplicates.
 */
export const REST_NOTIFICATION_ID = 'fitgymness.rest-timer';
const CHANNEL_ID = 'rest-timer';

export type AlertPermission = 'granted' | 'denied' | 'undetermined' | 'unsupported';

export interface RestAlertContent {
  title: string;
  body: string;
  channelName: string;
}

export interface RestNotifier {
  configure: (opts: { suppressInForeground: () => boolean; channelName: string }) => Promise<void>;
  getPermission: () => Promise<AlertPermission>;
  requestPermission: () => Promise<AlertPermission>;
  schedule: (delaySeconds: number, content: RestAlertContent) => Promise<void>;
  cancel: () => Promise<void>;
}

const supported = Platform.OS === 'ios' || Platform.OS === 'android';

function toPermission(p: Notifications.NotificationPermissionsStatus): AlertPermission {
  if (p.granted) return 'granted';
  const iosStatus = p.ios?.status;
  if (iosStatus === IosAuthorizationStatus.PROVISIONAL || iosStatus === IosAuthorizationStatus.EPHEMERAL) {
    return 'granted';
  }
  return p.status === 'undetermined' || p.canAskAgain ? 'undetermined' : 'denied';
}

export const expoRestNotifier: RestNotifier = {
  async configure({ suppressInForeground, channelName }) {
    if (!supported) return;
    Notifications.setNotificationHandler({
      // While the workout screen shows the timer, the in-app countdown and
      // haptic already signal the end: don't also show a banner or sound.
      handleNotification: async (n) => {
        const isRest = n.request.identifier === REST_NOTIFICATION_ID;
        const show = !(isRest && suppressInForeground());
        return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: show, shouldSetBadge: false };
      },
    });
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: channelName,
        importance: AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 150, 250],
      });
    }
  },
  async getPermission() {
    if (!supported) return 'unsupported';
    return toPermission(await Notifications.getPermissionsAsync());
  },
  async requestPermission() {
    if (!supported) return 'unsupported';
    return toPermission(
      await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } }),
    );
  },
  async schedule(delaySeconds, content) {
    if (!supported) return;
    await Notifications.cancelScheduledNotificationAsync(REST_NOTIFICATION_ID);
    await Notifications.scheduleNotificationAsync({
      identifier: REST_NOTIFICATION_ID,
      content: { title: content.title, body: content.body, sound: 'default', data: { kind: 'rest' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: delaySeconds, channelId: CHANNEL_ID },
    });
  },
  async cancel() {
    if (!supported) return;
    await Notifications.cancelScheduledNotificationAsync(REST_NOTIFICATION_ID);
    await Notifications.dismissNotificationAsync(REST_NOTIFICATION_ID).catch(() => undefined);
  },
};
