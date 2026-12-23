// Sound and screen of the phone.

let audio;
// iPhone only allows sound after a tap: call this from a button.
export function unlockSound() {
  try {
    // "transient" = a short sound on top of the music, without stopping it
    if (navigator.audioSession) navigator.audioSession.type = 'transient';
    audio ??= new AudioContext();
    if (audio.state !== 'running') audio.resume();
  } catch { /* no sound on this device */ }
}
export function beep(times = 3, frequency = 880) {
  if (!audio) return;
  for (let i = 0; i < times; i++) {
    const tone = audio.createOscillator(), volume = audio.createGain(), at = audio.currentTime + i * 0.28;
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0.4, at);
    volume.gain.exponentialRampToValueAtTime(0.001, at + 0.22);
    tone.connect(volume).connect(audio.destination);
    tone.start(at);
    tone.stop(at + 0.24);
  }
}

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
