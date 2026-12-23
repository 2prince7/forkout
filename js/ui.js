// Small helpers shared by all screens.

export const $ = selector => document.querySelector(selector);

// Every text typed by the user goes through here before reaching the HTML.
export const esc = text => String(text ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

// 62.5 → "62,5"
export const formatKg = value => value == null ? '' : String(value).replace('.', ',');

// 95 → "1:35"
export const formatTime = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

// Reads a number typed with a comma or a dot. Out of range → undefined.
export function readNumber(text, { min = 0, max = 9999, integer = true } = {}) {
  const clean = String(text).trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(clean)) return undefined;
  const value = integer ? Math.round(clean) : Math.round(clean * 100) / 100;
  return value >= min && value <= max ? value : undefined;
}

// "4 × 8", "3 × 8–10", "3 × 60 s". Sets that change are grouped: "2 × 7 + 1 × 6"
export function describeSets(sets) {
  if (!sets.length) return 'Nessuna serie';
  const one = s => s.duration_sec ? `${s.duration_sec} s` : s.reps_max ? `${s.reps_min}–${s.reps_max}` : `${s.reps_min}`;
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
