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

// The iPhone draws the keyboard over the page, and also moves the page up. The part still visible goes to the styles,
// so the whole page stays inside it, with the way back at the top.
const visible = window.visualViewport, page = document.documentElement;
let lastHeight = 0;
function followKeyboard() {
  const height = Math.round(visible.height), hidden = page.clientHeight - height, open = hidden > 100; // less than that is a bar of the browser
  page.classList.toggle('keyboard', open);
  page.style.setProperty('--view-top', `${Math.min(hidden, Math.max(0, Math.round(visible.offsetTop)))}px`);
  page.style.setProperty('--view-height', `${height}px`);
  if (open && height !== lastHeight) showField();
  lastHeight = height;
}
// The field being written stays between the bar at the top and the keyboard
function showField() {
  const screen = document.querySelector('#screen'), field = document.activeElement, bar = screen.querySelector('.top-bar, .top');
  if (!typing() || !bar || !screen.contains(field)) return;
  const { top, bottom } = field.getBoundingClientRect(), highest = bar.getBoundingClientRect().bottom + 30, lowest = screen.getBoundingClientRect().bottom - 14;
  if (bottom > lowest) screen.scrollTop += bottom - lowest;
  else if (top < highest) screen.scrollTop -= highest - top;
}
visible?.addEventListener('resize', followKeyboard);
visible?.addEventListener('scroll', followKeyboard);
