// Small helpers shared by all screens.

export const $ = selector => document.querySelector(selector);

// Every text typed by the user goes through here before reaching the HTML.
export const esc = text => String(text ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

// Safari ignores autocomplete="off" and offers "AutoFill Contact" on fields that look like contact data. No id or label may
// read as a name: this one carries an invisible character (word joiner) that splits the word for Safari only.
export const NAME = 'No\u2060me';

// 62.5 → "62,5"
export const formatKg = value => value == null ? '' : String(value).replace('.', ',');

// 95 → "1:35"
export const formatTime = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

// Up to a minute in seconds, then in minutes: "45 s", "20 min", "1:30 min"
export const formatDuration = seconds => seconds <= 60 ? `${seconds} s` : `${seconds % 60 ? formatTime(seconds) : seconds / 60} min`;

// Fields with a long duration are filled in with minutes: 90 → "1,5". Two decimals are enough to get the same seconds back.
export const toMinutes = seconds => String(Math.round(seconds / 60 * 100) / 100).replace('.', ',');
export function readMinutes(text, { min, max }) {
  const minutes = readNumber(text, { integer: false }), seconds = Math.round(minutes * 60);
  return seconds >= min && seconds <= max ? seconds : undefined;
}

// Reads a number typed with a comma or a dot. Out of range → undefined.
export function readNumber(text, { min = 0, max = 9999, integer = true } = {}) {
  const clean = String(text).trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(clean)) return undefined;
  const value = integer ? Math.round(clean) : Math.round(clean * 100) / 100;
  return value >= min && value <= max ? value : undefined;
}

// "4 × 8", "3 × 8–10", "3 × 60 s", "1 × 20 min". Sets that change are grouped: "2 × 7 + 1 × 6"
export function describeSets(sets) {
  if (!sets.length) return 'Nessuna serie';
  const one = s => s.duration_sec ? formatDuration(s.duration_sec) : s.reps_max ? `${s.reps_min}–${s.reps_max}` : `${s.reps_min}`;
  const groups = [];
  for (const text of sets.map(one)) {
    if (groups.at(-1)?.text === text) groups.at(-1).count++;
    else groups.push({ text, count: 1 });
  }
  return groups.map(g => `${g.count} × ${g.text}`).join(' + ');
}

// "60 kg", "60–70 kg", or empty for bodyweight
export function describeWeight(sets) {
  const weights = sets.map(s => s.weight_kg).filter(w => w != null);
  if (!weights.length) return '';
  const low = Math.min(...weights), high = Math.max(...weights);
  return (low === high ? formatKg(low) : `${formatKg(low)}–${formatKg(high)}`) + ' kg';
}

// "oggi", "ieri", "3 giorni fa", then the date
export function daysAgo(time) {
  const midnight = t => new Date(t).setHours(0, 0, 0, 0), days = Math.round((midnight(Date.now()) - midnight(time)) / 86400000);
  return days <= 0 ? 'oggi' : days === 1 ? 'ieri' : days < 7 ? `${days} giorni fa` : `il ${new Date(time).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })}`;
}

// Reads a web address, with or without "https://" in front. Not valid → undefined.
export function readLink(text) {
  const clean = text.trim();
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(clean) ? clean : 'https://' + clean);
    return url.protocol === 'https:' && url.hostname.includes('.') ? url.href : undefined;
  } catch { return undefined; }
}

// Opens the demonstration of an exercise. Nothing when the link is missing.
export const videoLink = url => url ? `<a class="video" href="${esc(url)}" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.500v13l10.500-6.500z"/></svg>Video</a>` : '';

// The way back stays in sight while the page scrolls. "attributes" say what the button does.
export const backBar = (attributes, label) => `<div class="top-bar"><button class="back" ${attributes}>‹ ${label}</button></div>`;
export const backTo = (screen, label) => backBar(`data-action="go" data-id="${screen}"`, label);

export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// Bottom message, with an undo button when a function is passed.
let timer, undoAction;
export function toast(message, onUndo) {
  undoAction = onUndo;
  $('#toast').innerHTML = `<span>${esc(message)}</span>${onUndo ? '<button data-action="undo">Annulla</button>' : ''}`;
  $('#toast').hidden = false;
  clearTimeout(timer);
  timer = setTimeout(hideToast, onUndo ? 6000 : 3500);
}
export function hideToast() { $('#toast').hidden = true; undoAction = null; }
export function runUndo() { const action = undoAction; hideToast(); action?.(); }
