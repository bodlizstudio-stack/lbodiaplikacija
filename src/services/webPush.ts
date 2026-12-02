import { Platform } from 'react-native';
import { ReminderSchedule } from './reminders';

/**
 * Browser notification + Web Push helpers.
 *
 * iOS only allows notifications for web apps that were added to the home
 * screen (iOS 16.4+), and the permission prompt must follow a tap.
 */

export type NotificationSupport =
  | 'unsupported' // no Notification API at all
  | 'needs-install' // iOS Safari tab: must be added to the home screen first
  | 'default'
  | 'granted'
  | 'denied';

const isWeb = () => Platform.OS === 'web' && typeof window !== 'undefined' && typeof navigator !== 'undefined';

export function isIOS() {
  if (!isWeb()) return false;
  const ua = navigator.userAgent || '';
  // iPadOS reports itself as Mac; detect touch.
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && (navigator as any).maxTouchPoints > 1);
}

export function isStandalone() {
  if (!isWeb()) return false;
  return (
    (navigator as any).standalone === true ||
    (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches)
  );
}

export function getNotificationSupport(): NotificationSupport {
  if (!isWeb()) return 'unsupported';
  if (!('Notification' in window)) return isIOS() && !isStandalone() ? 'needs-install' : 'unsupported';
  if (isIOS() && !isStandalone()) return 'needs-install';
  return Notification.permission as NotificationSupport;
}

function urlBase64ToUint8Array(base64: string) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Service worker registration, or null if none becomes ready in time. */
async function getRegistration(timeoutMs = 4000): Promise<ServiceWorkerRegistration | null> {
  if (!isWeb() || !('serviceWorker' in navigator)) return null;
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (!existing) return null;
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ]);
  } catch {
    return null;
  }
}

async function serverConfig(): Promise<{ configured: boolean; publicKey: string | null }> {
  try {
    const res = await fetch('/api/notifications/subscribe', { cache: 'no-store' });
    if (!res.ok) return { configured: false, publicKey: null };
    const json = await res.json();
    return { configured: Boolean(json.webPushConfigured && json.vapidPublicKey), publicKey: json.vapidPublicKey || null };
  } catch {
    return { configured: false, publicKey: null };
  }
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await getRegistration();
  if (!reg || !('pushManager' in reg)) return null;
  try {
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

async function postSchedule(sub: PushSubscription, schedule: ReminderSchedule) {
  const res = await fetch('/api/notifications/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subscription: sub.toJSON(), schedule }),
  });
  return res.ok;
}

export type EnableResult =
  | { permission: 'granted'; push: 'subscribed' | 'server-not-configured' | 'unavailable' | 'failed' }
  | { permission: 'denied' | 'default' | 'unsupported'; push: 'none' };

/**
 * Asks for permission (must run from a tap), then subscribes this device to
 * Web Push and uploads the reminder schedule.
 */
export async function enableNotifications(schedule: ReminderSchedule): Promise<EnableResult> {
  if (!isWeb() || !('Notification' in window)) return { permission: 'unsupported', push: 'none' };
  let permission = Notification.permission;
  if (permission === 'default') {
    try {
      permission = await Notification.requestPermission();
    } catch {
      permission = Notification.permission;
    }
  }
  if (permission !== 'granted') return { permission: permission as 'denied' | 'default', push: 'none' };

  const reg = await getRegistration();
  if (!reg || !('pushManager' in reg)) return { permission: 'granted', push: 'unavailable' };
  const cfg = await serverConfig();
  if (!cfg.configured || !cfg.publicKey) return { permission: 'granted', push: 'server-not-configured' };

  try {
    let sub = await reg.pushManager.getSubscription();
    const wanted = urlBase64ToUint8Array(cfg.publicKey);
    // Re-subscribe if the server key changed.
    if (sub && sub.options?.applicationServerKey) {
      const have = new Uint8Array(sub.options.applicationServerKey as ArrayBuffer);
      if (have.length !== wanted.length || have.some((b, i) => b !== wanted[i])) {
        await sub.unsubscribe().catch(() => undefined);
        sub = null;
      }
    }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: wanted });
    const ok = await postSchedule(sub, schedule);
    return { permission: 'granted', push: ok ? 'subscribed' : 'failed' };
  } catch {
    return { permission: 'granted', push: 'failed' };
  }
}

/** Uploads the schedule if this device already has a push subscription. */
export async function syncPushSchedule(schedule: ReminderSchedule): Promise<boolean> {
  if (getNotificationSupport() !== 'granted') return false;
  const sub = await currentSubscription();
  if (!sub) return false;
  try {
    return await postSchedule(sub, schedule);
  } catch {
    return false;
  }
}

export async function hasPushSubscription() {
  return Boolean(await currentSubscription());
}

export async function sendTestPush(lang: 'sl' | 'en'): Promise<'sent' | 'no-subscription' | 'failed'> {
  const sub = await currentSubscription();
  if (!sub) return 'no-subscription';
  try {
    const res = await fetch('/api/notifications/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subscription: sub.toJSON(), action: 'test', lang }),
    });
    return res.ok ? 'sent' : 'failed';
  } catch {
    return 'failed';
  }
}

/** Shows a system notification from the page (used while the app is open). */
export async function showLocalNotification(title: string, body: string, url: string, tag: string) {
  if (getNotificationSupport() !== 'granted') return false;
  try {
    const reg = await getRegistration(1500);
    if (reg) {
      await reg.showNotification(title, { body, icon: '/logo.jpg', badge: '/logo.jpg', tag, data: { url } });
      return true;
    }
    // eslint-disable-next-line no-new
    new Notification(title, { body, icon: '/logo.jpg', tag });
    return true;
  } catch {
    return false;
  }
}
