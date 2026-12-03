import { api } from './api';

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function subscribeBrowserToPush(deviceLabel?: string): Promise<{
  supported: boolean;
  permission: NotificationPermission;
  subscribed: boolean;
  reason?: string;
}> {
  if (!isWebPushSupported()) {
    return {
      supported: false,
      permission: 'default',
      subscribed: false,
      reason: 'Web Push is not supported in this browser or context (requires HTTPS and installed Home Screen app on iOS 16.4+).',
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      supported: true,
      permission,
      subscribed: false,
      reason: 'Notification permission was not granted. In-app reminders remain active.',
    };
  }

  const keyRes = await api.get('/notifications/vapid-public-key');
  const { configured, publicKey } = keyRes.data?.data || {};
  if (!configured || !publicKey) {
    return {
      supported: true,
      permission,
      subscribed: false,
      reason: 'Server VAPID keys are not configured yet. In-app reminders remain active.',
    };
  }

  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }

  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    return {
      supported: true,
      permission,
      subscribed: false,
      reason: 'Browser returned an incomplete push subscription.',
    };
  }

  await api.post('/notifications/push/subscribe', {
    endpoint: json.endpoint,
    keys: {
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
    },
    deviceLabel: deviceLabel || navigator.platform || 'Web Browser',
  });

  return { supported: true, permission, subscribed: true };
}

export async function unsubscribeBrowserFromPush(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (subscription) {
    await api.post('/notifications/push/unsubscribe', { endpoint: subscription.endpoint }).catch(() => undefined);
    await subscription.unsubscribe().catch(() => undefined);
  }
}
