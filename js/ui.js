// Piccole funzioni usate da tutte le schermate.

export const $ = selector => document.querySelector(selector);

// Ogni testo scritto dall'utente passa da qui prima di finire nell'HTML.
export const esc = text => String(text ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

// 62.5 → "62,5"
export const formatKg = value => value == null ? '' : String(value).replace('.', ',');

// Legge un numero scritto con virgola o punto. Fuori dai limiti → undefined.
export function readNumber(text, { min = 0, max = 9999, integer = true } = {}) {
  const clean = String(text).trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(clean)) return undefined;
  const value = integer ? Math.round(clean) : Math.round(clean * 100) / 100;
  return value >= min && value <= max ? value : undefined;
}

// "4 × 8", "3 × 8–10", "3 × 60 s"
export function describeSets(sets) {
  if (!sets.length) return 'Nessuna serie';
  const one = s => s.duration_sec ? `${s.duration_sec} s` : s.reps_max ? `${s.reps_min}–${s.reps_max}` : `${s.reps_min}`;
  const kinds = [...new Set(sets.map(one))];
  return `${sets.length} × ${kinds.length === 1 ? kinds[0] : kinds.join('/')}`;
}

// "60 kg", "60–70 kg", oppure vuoto se è a corpo libero
export function describeWeight(sets) {
  const weights = sets.map(s => s.weight_kg).filter(w => w != null);
  if (!weights.length) return '';
  const low = Math.min(...weights), high = Math.max(...weights);
  return (low === high ? formatKg(low) : `${formatKg(low)}–${formatKg(high)}`) + ' kg';
}

export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// Messaggio in basso, con pulsante "Annulla" se si passa una funzione.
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
