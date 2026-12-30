// Food catalog: search, edit, archive, new food.
import { state } from '../state.js';
import { foodIcon, categoryTag, FOOD_CATEGORIES, FOOD_ICONS } from '../food.js';
import { esc, backTo, NAME } from '../ui.js';
import { choiceList, namesOf } from '../dropdown.js';

const lists = (prefix, category, icon, attributes = '') => `<div class="grid2">
  ${choiceList('Categoria', namesOf(FOOD_CATEGORIES), category, `name="${prefix}-category" ${attributes} data-column="category"`)}
  ${choiceList('Icona', namesOf(FOOD_ICONS), icon, `name="${prefix}-icon" ${attributes} data-column="icon"`)}</div>`;

// "extra" goes below the list, or below the filters when the window is wide
const filters = (extra = '', withAny = false) => `<div class="catalog"><div class="filters">
  <label class="field">Cerca<input id="search" type="search" autocomplete="off" placeholder="es. riso" value="${esc(state.view.search)}"></label>
  ${choiceList('Categoria', [['', 'Tutte'], ...namesOf(FOOD_CATEGORIES)], state.view.group, 'name="group" data-field="group"')}</div>
  <ul class="rows" id="food-list" style="margin:10px 0 24px" ${withAny ? 'data-any' : ''}>${foodList(withAny)}</ul>${extra}</div>`;

export const foodPicker = withAny => filters('', withAny);

export const foodsScreen = () => `<div class="pad">${backTo('settings', 'Impostazioni')}<h1>Alimenti</h1>
  ${filters(`<div class="new-exercise"><h2 class="section">Nuovo alimento</h2>
  <form class="card padded" data-form="newFood" novalidate>
    <label class="field" style="margin-top:0">${NAME}<input id="new-food" maxlength="80" autocomplete="off"></label>
    ${lists('new', '', '')}
    <button class="main" style="margin-top:16px">Aggiungi al catalogo</button>
  </form></div>`)}</div>`;

export function foodList(withAny) {
  const { search, group, adding } = state.view, text = search.trim().toLowerCase();
  const found = state.foods
    .filter(food => (!adding || !food.archived_at) && (!group || food.category === group) && food.name.toLowerCase().includes(text))
    .sort((a, b) => !!a.archived_at - !!b.archived_at || FOOD_CATEGORIES.indexOf(a.category) - FOOD_CATEGORIES.indexOf(b.category) || a.name.localeCompare(b.name, 'it'));
  const any = withAny && !text && !group ? '<li><span><b>A scelta</b><span class="dim small">Decidi al momento tra le possibilità del pasto</span></span><button class="ghost" data-action="pickFood" data-id="any">Scegli</button></li>' : '';
  return any + found.map(food => {
    const label = `${foodIcon(food)}<span class="${food.archived_at ? 'dim' : ''}"><b>${esc(food.name)}</b>${categoryTag(food)}${food.archived_at ? '<span class="small">Archiviato</span>' : ''}</span>`;
    if (adding) return `<li>${label}<button class="ghost" data-action="pickFood" data-id="${food.id}">Scegli</button></li>`;
    const open = state.view.foodId === food.id;
    return `<li class="fold"><button data-action="openFood" data-id="${food.id}" aria-expanded="${open}">${label}<span class="fold-arrow" aria-hidden="true">›</span></button>${open ? editor(food) : ''}</li>`;
  }).join('') || any || '<li>Nessun alimento trovato.</li>';
}

const editor = food => `<div>
  <label class="field" style="margin-top:0">${NAME}<input id="edit-food" data-field="food" data-column="name" maxlength="80" autocomplete="off" value="${esc(food.name)}"></label>
  ${lists('edit', food.category, food.icon, 'data-field="food"')}
  <div class="actions" style="flex-wrap:nowrap;justify-content:space-between">
    <p class="dim small">${food.archived_at ? 'Non compare quando componi un pasto.' : 'Se lo archivi resta nei piani, ma non lo trovi più tra quelli da aggiungere.'}</p>
    <button class="link" data-action="toggleFoodArchive" data-id="${food.id}">${food.archived_at ? 'Riattiva' : 'Archivia'}</button>
  </div></div>`;
