// Rest-end notification. It is sent by Supabase, so it also arrives with the
// phone locked, when the app is suspended. It needs signal: without it, only
// the sound of the open app remains.
import { state } from './state.js';
import { PUSH_PUBLIC_KEY } from './config.js';
import * as db from './db.js';

// On iPhone these exist only when the app is opened from the Home Screen.
const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const TAG = 'rest';

const keyBytes = () => Uint8Array.from(atob(PUSH_PUBLIC_KEY.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
const saveDevice = subscription => {
  const { endpoint, keys } = subscription.toJSON();
  return db.savePushSubscription({ endpoint, p256dh: keys.p256dh, auth: keys.auth });
};

// Reads whether this phone receives the notifications: on, off, blocked or unsupported.
export async function loadAlerts() {
  state.alerts = 'unsupported';
  if (!supported) return;
  if (Notification.permission === 'denied') { state.alerts = 'blocked'; return; }
  const subscription = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
  state.alerts = subscription && Notification.permission === 'granted' ? 'on' : 'off';
  if (state.alerts === 'on') await saveDevice(subscription); // in case the server lost it
}

// Call it from a tap: the phone asks for permission only then.
export async function turnOnAlerts() {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') { state.alerts = permission === 'denied' ? 'blocked' : 'off'; return; }
  const { pushManager } = await navigator.serviceWorker.ready;
  await saveDevice(await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes() }));
  state.alerts = 'on';
}

export async function turnOffAlerts() {
  const subscription = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
  if (subscription) {
    await db.deletePushSubscription(subscription.endpoint);
    await subscription.unsubscribe();
  }
  state.alerts = 'off';
}

export async function clearNotifications() {
  if (!supported) return;
  const shown = await (await navigator.serviceWorker.ready).getNotifications({ tag: TAG });
  shown.forEach(notification => notification.close());
}

// Keeps Supabase aligned with the rest on screen. Called after every tap and by
// the timers: it does something only when the end of the rest has changed.
let sent = null, busy = false, retryAt = 0;
export async function syncRestAlert(message) {
  const rest = state.workout?.rest, left = rest ? rest.endsAt - Date.now() : 0;
  // with the app on screen the sound is enough: cancel shortly before the end
  const target = state.alerts === 'on' && rest && !rest.rung && left > (document.hidden ? 0 : 3000) ? rest.endsAt : null;
  if (busy || target === sent || Date.now() < retryAt) return;
  busy = true;
  try {
    await (target ? db.startRest(left / 1000, message()) : db.cancelRest());
    sent = target;
  } catch {
    sent = undefined; // unknown: it may have arrived anyway
    retryAt = Date.now() + 5000;
  } finally { busy = false; }
}
