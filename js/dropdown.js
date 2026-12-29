// Lists drawn by the app: the ones of the phone all look different.
import { esc } from './ui.js';

// A field that opens a list under it, without redrawing the page, so what is being typed stays there.
// "rows" are [value, text], "attributes" go on every option and must include a "name".
export const choiceList = (label, rows, selected, attributes) => {
  const chosen = rows.find(([value]) => value === selected) ?? rows[0];
  return `<div class="field">${label}<details class="list"><summary>${shown(chosen[1])}</summary><div class="options">${rows.map(row =>
    `<label><input type="radio" ${attributes} value="${esc(row[0])}" ${row === chosen ? 'checked' : ''}>${shown(row[1])}</label>`).join('')}</div></details></div>`;
};
const shown = text => `<span>${esc(text)}</span>`;

// A missing value shows as such, instead of looking like the first of the list
export const namesOf = (list, selected) => [...(selected === null ? [['', 'Nessuno']] : []), ...list.map(name => [name, name])];

const closeLists = except => document.querySelectorAll('.list[open]').forEach(list => { if (list !== except) list.open = false; });
document.addEventListener('click', event => closeLists(event.target.closest('.list')));
document.addEventListener('keydown', event => { if (event.key === 'Escape') closeLists(); });
// Once open it comes in sight, with the chosen option in the middle
document.addEventListener('toggle', ({ target }) => {
  if (!target.open || !target.matches('.list')) return;
  const options = target.querySelector('.options'), chosen = options.querySelector(':checked')?.parentElement;
  if (chosen) options.scrollTop = chosen.offsetTop - options.clientHeight / 2;
  options.scrollIntoView({ block: 'nearest' });
}, true);
// Shows what was picked and closes
export function showChoice(input) {
  const list = input.closest('.list');
  if (!list) return;
  list.querySelector('summary').innerHTML = input.nextElementSibling.outerHTML;
  list.open = false;
}
