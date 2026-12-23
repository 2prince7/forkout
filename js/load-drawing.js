// Draws the load of an exercise: plates on the bar, dumbbells or weight stack.
import { formatKg } from './ui.js';

// Weight of the empty bars. EZ bars vary by model: 10 kg is a typical one.
const BARS = {
  'Bilanciere': { kg: 20, name: 'bilanciere', grip: '<rect x="100" y="67" width="160" height="6" fill="var(--slab)"/>' },
  'Barra angolata': { kg: 10, name: 'barra', grip: '<path d="M100 70H128L146 82L164 64L180 74L196 64L214 82L232 70H260" fill="none" stroke="var(--steel)" stroke-width="7" stroke-linejoin="round"/>' },
};
// weight, color, height, width
const PLATES = [
  [25, '#d3271f', 120, 20], [20, '#2456c9', 120, 18], [15, '#f2c200', 120, 15], [10, '#2c8f4e', 120, 12],
  [5, '#f4f1ee', 84, 10], [2.5, '#3a3432', 62, 8], [1.25, '#a8a19e', 50, 6],
];
const svg = content => `<svg viewBox="0 0 360 140" aria-hidden="true">${content}</svg>`;

// Returns { drawing, caption }, or null when there is nothing to draw.
// Without a weight it draws the empty equipment, taking the same space: if the
// drawing appeared only later, the buttons below would move under the finger.
export function loadDrawing(equipment, weight) {
  const bar = BARS[equipment];
  const empty = bar ? () => svg(drawBar(bar)) : { Manubri: () => dumbbells(0).drawing, Macchina: () => stack(0).drawing, Cavi: () => stack(0).drawing }[equipment];
  if (weight == null) return empty ? { drawing: empty(), caption: 'Scrivi il peso che usi' } : null;
  if (bar) return barbell(weight, bar);
  if (equipment === 'Manubri') return dumbbells(weight);
  if (equipment === 'Macchina' || equipment === 'Cavi') return stack(weight);
  return null;
}

function barbell(weight, bar) {
  if (weight < bar.kg) return { drawing: svg(drawBar(bar)), caption: `Meno del peso a vuoto: ${bar.name} da ${bar.kg} kg` };
  let rest = (weight - bar.kg) / 2, offset = 0;
  const plates = [], used = [];
  for (const [kg, color, height, width] of PLATES) {
    while (rest >= kg - 0.001 && offset < 88) {
      plates.push({ offset, color, height, width });
      used.push(formatKg(kg));
      offset += width + 2;
      rest -= kg;
    }
  }
  const side = right => plates.map(p => {
    const x = right ? 262 + p.offset : 98 - p.offset - p.width, y = 70 - p.height / 2;
    return `<rect x="${x}" y="${y}" width="${p.width}" height="${p.height}" rx="3" fill="${p.color}" stroke="#20151455"/>
      <rect x="${x}" y="${y + 4}" width="${p.width / 3}" height="${p.height - 8}" rx="2" fill="#ffffff40"/>`;
  }).join('');
  const missing = rest > 0.01 ? `, restano ${formatKg(+rest.toFixed(2))} kg` : '';
  return {
    drawing: svg(drawBar(bar) + side(true) + side(false)),
    caption: used.length || missing ? `Per lato: ${used.join(' + ') || '0'} kg${missing} (${bar.name} da ${bar.kg})` : `Solo ${bar.name}, ${bar.kg} kg`,
  };
}
const drawBar = bar => `<rect y="65" width="100" height="10" rx="4" fill="var(--steel)"/><rect x="260" y="65" width="100" height="10" rx="4" fill="var(--steel)"/>${bar.grip}
  <rect x="92" y="56" width="8" height="28" rx="2" fill="var(--steel)"/><rect x="260" y="56" width="8" height="28" rx="2" fill="var(--steel)"/>`;

function dumbbells(weight) {
  const height = 92 * Math.min(1, 0.45 + weight / 55), y = 70 - height / 2;
  const head = x => `<rect x="${x}" y="${y}" width="34" height="${height}" rx="8" fill="#3a3432"/>
    <rect x="${x + 5}" y="${y + 5}" width="8" height="${height - 10}" rx="4" fill="#ffffff30"/><rect x="${x + 14}" y="${y}" width="7" height="${height}" fill="var(--accent)"/>`;
  const one = x => `<g transform="translate(${x})"><rect x="42" y="63" width="76" height="14" rx="6" fill="var(--steel)"/>${head(8)}${head(118)}</g>`;
  return { drawing: svg(one(10) + one(190)), caption: `${formatKg(weight)} kg per manubrio` };
}

function stack(weight) {
  const slabKg = weight > 100 ? 10 : 5, lifted = Math.min(20, Math.ceil(weight / slabKg)), pin = 8 + Math.max(0, lifted - 1) * 6.5;
  const slabs = Array.from({ length: 20 }, (_, i) =>
    `<rect x="110" y="${8 + i * 6.5}" width="140" height="5.3" rx="1.5" fill="${i < lifted ? 'var(--accent)' : 'var(--slab)'}"/>`).join('');
  return {
    drawing: svg(`<rect x="177" width="6" height="10" fill="var(--steel)"/>${slabs}
      <rect x="236" y="${pin - 1}" width="46" height="7" rx="3" fill="#f2c200" stroke="#20151466"/><circle cx="286" cy="${pin + 2.5}" r="8" fill="#f2c200" stroke="#20151466"/>`),
    caption: `Perno a ${formatKg(weight)} kg`,
  };
}
