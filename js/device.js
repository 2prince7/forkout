// Keeps the screen on. The phone drops the lock when the app is hidden,
// so app.js asks for it again when the app comes back.
let lock = null, wanted = false;
export async function keepScreenOn(on) {
  wanted = on;
  if (!on) { lock?.release().catch(() => {}); lock = null; return; }
  if (lock && !lock.released) return;
  try {
    lock = await navigator.wakeLock.request('screen');
    if (!wanted) { lock.release().catch(() => {}); lock = null; }
  } catch { lock = null; }
}
