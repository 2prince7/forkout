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

// Safari has its own events for the two-finger zoom, besides "touch-action" in the styles.
document.addEventListener('gesturestart', event => event.preventDefault());

// After a rotation, or when the keyboard closes, the iPhone can leave the whole page shifted.
// It settles a little later than the event, so the page goes back in place twice.
const typing = () => document.activeElement?.matches('input, select, textarea');
const backInPlace = () => { if (!typing()) window.scrollTo(0, 0); };
const settle = () => { requestAnimationFrame(backInPlace); setTimeout(backInPlace, 350); };
addEventListener('orientationchange', settle);
document.addEventListener('focusout', settle);
