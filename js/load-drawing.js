// Draws the load of an exercise: plates on the bar, dumbbells or weight stack.
import { formatKg } from './ui.js';

const BAR_KG = 20;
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
  const empty = { Bilanciere: () => svg(bar()), Manubri: () => dumbbells(0).drawing, Macchina: () => stack(0).drawing, Cavi: () => stack(0).drawing }[equipment];
  if (weight == null) return empty ? { drawing: empty(), caption: 'Scrivi il peso che usi' } : null;
  if (equipment === 'Bilanciere') return barbell(weight);
  if (equipment === 'Manubri') return dumbbells(weight);
  if (equipment === 'Macchina' || equipment === 'Cavi') return stack(weight);
  return null;
}

function barbell(weight) {
  if (weight < BAR_KG) return { drawing: svg(bar()), caption: `Meno del bilanciere da ${BAR_KG} kg` };
  let rest = (weight - BAR_KG) / 2, offset = 0;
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
    drawing: svg(bar() + side(true) + side(false)),
    caption: used.length || missing ? `Per lato: ${used.join(' + ') || '0'} kg${missing} (bilanciere da ${BAR_KG})` : `Solo bilanciere, ${BAR_KG} kg`,
  };
}
const bar = () => `<rect y="65" width="360" height="10" rx="4" fill="var(--steel)"/><rect x="100" y="67" width="160" height="6" fill="var(--slab)"/>
  <rect x="92" y="56" width="8" height="28" rx="2" fill="var(--steel)"/><rect x="260" y="56" width="8" height="28" rx="2" fill="var(--steel)"/>`;

function dumbbells(weight) {
  const height = 92 * Math.min(1, 0.45 + weight / 55), y = 70 - height / 2;
  const head = x => `<rect x="${x}" y="${y}" width="34" height="${height}" rx="8" fill="#3a3432"/>
    <rect x="${x + 5}" y="${y + 5}" width="8" height="${height - 10}" rx="4" fill="#ffffff30"/><rect x="${x + 14}" y="${y}" width="7" height="${height}" fill="#d3271f"/>`;
  const one = x => `<g transform="translate(${x})"><rect x="42" y="63" width="76" height="14" rx="6" fill="var(--steel)"/>${head(8)}${head(118)}</g>`;
  return { drawing: svg(one(10) + one(190)), caption: `${formatKg(weight)} kg per manubrio` };
}

function stack(weight) {
  const slabKg = weight > 100 ? 10 : 5, lifted = Math.min(20, Math.ceil(weight / slabKg)), pin = 8 + Math.max(0, lifted - 1) * 6.5;
  const slabs = Array.from({ length: 20 }, (_, i) =>
    `<rect x="110" y="${8 + i * 6.5}" width="140" height="5.3" rx="1.5" fill="${i < lifted ? '#d3271f' : 'var(--slab)'}"/>`).join('');
  return {
    drawing: svg(`<rect x="177" width="6" height="10" fill="var(--steel)"/>${slabs}
      <rect x="236" y="${pin - 1}" width="46" height="7" rx="3" fill="#f2c200" stroke="#20151466"/><circle cx="286" cy="${pin + 2.5}" r="8" fill="#f2c200" stroke="#20151466"/>`),
    caption: `Perno a ${formatKg(weight)} kg`,
  };
}
