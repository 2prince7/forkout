// Diet plans: the week, the meals with their substitutions, adding a food.
import { state, openDietPlan, openMeal, menuOf, foodById, WEEKDAYS } from '../state.js';
import { foodName, formatQuantity, unitOf, inWords, lower, menuParts, menuInWords, FOOD_UNITS } from '../food.js';
import { esc, plural, backBar, backTo, NAME } from '../ui.js';
import { choiceList } from '../dropdown.js';
import { foodPicker } from './foods.js';

export function plansScreen() {
  const { view } = state, plan = openDietPlan();
  if (plan && view.adding && openMeal()) return addFoodScreen(plan);
  if (plan && view.weekday) return dayScreen(plan);
  if (plan && openMeal()) return mealScreen(plan);
  return `<div class="pad">${backTo('settings', 'Impostazioni')}<h1>Piani dieta</h1>${plan ? planPage(plan) : `<p style="margin-bottom:16px">Un piano raccoglie i pasti, le loro sostituzioni e il menù della settimana.</p>
    <button class="main" data-action="newPlan">Crea il primo piano</button>`}</div>`;
}

function planPage(plan) {
  const week = state.view.planTab === 'week';
  return `
    <div class="chips">${state.dietPlans.map(p => `<button data-action="openPlan" data-id="${p.id}" aria-pressed="${p === plan}">${esc(p.name)}</button>`).join('')}
      <button data-action="newPlan">+ Nuovo</button></div>
    <label class="field" style="margin-top:18px">${NAME} del piano<input id="plan-label" data-field="planName" autocomplete="off" maxlength="60" value="${esc(plan.name)}"></label>
    <label class="field">Note<textarea id="plan-notes" data-field="planNotes" rows="2" maxlength="1000">${esc(plan.notes)}</textarea></label>
    <div style="margin-top:10px">${plan.is_active ? '<p class="dim">È il piano attivo: lo vedi nella Home.</p>' : '<button class="ghost" data-action="activatePlan">Rendi attivo</button>'}</div>
    <div class="segments">${[['week', 'Settimana'], ['meals', 'Pasti e sostituzioni']].map(([id, label]) => `<button data-action="choosePlanTab" data-id="${id}" aria-pressed="${id === state.view.planTab}">${label}</button>`).join('')}</div>
    <div class="days">${week ? WEEKDAYS.map((name, i) => row('openWeekday', i + 1, name, daySummary(plan, i + 1), name[0])).join('') : plan.meals.map(meal => row('openMeal', meal.id, meal.name, mealSummary(meal))).join('')}</div>
    ${week ? '' : '<button class="ghost wide" data-action="addMeal">+ Aggiungi pasto</button>'}
    ${plan.is_active ? '' : '<p class="apart"><button class="link" data-action="deletePlan">Elimina questo piano</button></p>'}`;
}
const row = (action, id, title, text, letter) => `<div class="card"><button data-action="${action}" data-id="${id}">${letter ? `<span class="icon letter" aria-hidden="true">${letter}</span>` : ''}
  <span><span class="num day-name">${esc(title)}</span><br><span class="dim small">${esc(text)}</span></span><span aria-hidden="true">›</span></button></div>`;

// Only the meals with several components, or all of them if there is none
function daySummary(plan, weekday) {
  const main = plan.meals.filter(meal => meal.parts.length > 1), meals = main.length ? main : plan.meals;
  return meals.map(meal => `${meal.name}: ${lower(menuInWords(meal, menuOf(meal, weekday), 2))}`).join(' · ') || 'Ancora nessun pasto';
}
const mealSummary = ({ parts }) => parts.length === 1 ? plural(parts[0].options.length, 'scelta', 'scelte') : parts.map(part => part.name).join(', ') || 'Ancora vuoto';

// ---------- One day of the week ----------
function dayScreen(plan) {
  const { weekday } = state.view, others = WEEKDAYS.map((name, i) => [String(i + 1), name]).filter(([id]) => +id !== weekday);
  return `<div class="pad narrow">${backBar('data-action="closePlanPage"', esc(plan.name))}<h1>${WEEKDAYS[weekday - 1]}</h1>
    <div class="copy-day">${choiceList('Copia da un altro giorno', [['', 'Scegli il giorno'], ...others], '', 'name="copy-day" data-field="copyDay"')}</div>
    ${plan.meals.map(meal => {
      const menu = menuOf(meal, weekday), open = state.view.mealId === meal.id;
      return `<div class="card"><button data-action="toggleMenuMeal" data-id="${meal.id}" aria-expanded="${open}"><span><b>${esc(meal.name)}</b><br><span class="dim small">${esc(menuInWords(meal, menu))}</span></span><span class="fold-arrow" aria-hidden="true">›</span></button>
        ${open ? menuEditor(meal, menu) : ''}</div>`;
    }).join('')}</div>`;
}
const menuEditor = (meal, menu) => `<div class="editor">
  <div class="segments" style="margin:4px 0 6px"><button data-action="setFree" data-id="" aria-pressed="${!menu?.is_free}">Con alimenti</button><button data-action="setFree" data-id="free" aria-pressed="${!!menu?.is_free}">Libero</button></div>
  ${menu?.is_free ? `<label class="field">Nota, facoltativa<input id="free-notes" data-field="freeNotes" autocomplete="off" maxlength="80" placeholder="es. pizza" value="${esc(menu.notes)}"></label>`
    : `${menuParts(meal, menu).map(({ part, foods }) => `<p class="part-title small">${esc(part.name)}</p>${foods.map(foodRow).join('')}`).join('')}
      <button class="ghost wide" style="margin-top:16px" data-action="startAdding">+ Aggiungi alimento</button>`}</div>`;

function foodRow(item) {
  const name = item.food_id ? foodName(item) : 'A scelta', text = item.is_alternative ? `<span class="dim">oppure</span> ${esc(lower(name))}` : esc(name);
  const label = `<span>${text}${item.notes ? `<br><span class="dim small">${esc(item.notes)}</span>` : ''}</span>`;
  const remove = `<button data-action="removeFood" data-id="${item.id}" aria-label="Togli ${esc(name)}">✕</button>`;
  if (!item.food_id || item.unit === 'a volontà') return `<div class="food-row plain">${label}<span class="dim small">${item.food_id ? item.unit : ''}</span>${remove}</div>`;
  return `<div class="food-row">${label}<input id="quantity-${item.id}" data-field="quantity" data-id="${item.id}" autocomplete="off" aria-label="Quantità, ${esc(name)}" placeholder="–" value="${formatQuantity(item)}"><span class="dim small">${unitOf(item)}</span>${remove}</div>`;
}

// ---------- One meal of the plan, with its substitutions ----------
function mealScreen(plan) {
  const meal = openMeal(), index = plan.meals.indexOf(meal);
  return `<div class="pad narrow">${backBar('data-action="closePlanPage"', esc(plan.name))}
    <label class="field">${NAME} del pasto<input id="meal-label" data-field="mealName" autocomplete="off" maxlength="60" value="${esc(meal.name)}"></label>
    <label class="field" style="margin-bottom:18px">Nota, facoltativa<input id="meal-notes" data-field="mealNotes" autocomplete="off" maxlength="60" placeholder="es. solo se hai fame" value="${esc(meal.notes)}"></label>
    ${meal.parts.map(partCard).join('')}
    <button class="ghost wide" data-action="addPart">+ Aggiungi parte</button>
    ${plan.meals.length > 1 ? `<div class="actions" style="justify-content:center">
      <button class="ghost" data-action="moveMeal" data-step="-1" ${index ? '' : 'disabled'}>Pasto prima</button>
      <button class="ghost" data-action="moveMeal" data-step="1" ${index < plan.meals.length - 1 ? '' : 'disabled'}>Pasto dopo</button></div>
      <p class="dim small" style="text-align:center;margin-top:6px">Posizione nella giornata: ${index + 1} di ${plan.meals.length}</p>` : ''}
    <p class="apart"><button class="link" data-action="deleteMeal">Elimina questo pasto</button></p></div>`;
}
function partCard(part) {
  const open = state.view.partId === part.id, [base, ...others] = part.options;
  return `<div class="card"><button data-action="togglePart" data-id="${part.id}" aria-expanded="${open}"><span><b>${esc(part.name)}</b><br><span class="dim small">${base ? esc(inWords(base.foods)) + (others.length ? `, più ${plural(others.length, 'sostituzione', 'sostituzioni')}` : '') : 'Ancora vuoto'}</span></span><span class="fold-arrow" aria-hidden="true">›</span></button>
    ${open ? `<div class="editor"><label class="field" style="margin:0 0 6px">${NAME} della parte<input id="part-label" data-field="partName" autocomplete="off" maxlength="60" value="${esc(part.name)}"></label>
      ${part.options.map((option, i) => `<div class="option">${i < 2 ? `<p class="part-title small">${i ? 'Sostituzioni' : 'Scelta base'}</p>` : ''}${option.foods.map(foodRow).join('')}</div>`).join('')}
      <button class="ghost wide" style="margin-top:16px" data-action="startAdding">+ Aggiungi alimento</button>
      <p style="margin-top:10px;text-align:right"><button class="link" data-action="deletePart">Togli questa parte</button></p></div>` : ''}</div>`;
}

// ---------- Adding a food, to the menu of a day or to the options of a component ----------
function addFoodScreen() {
  const { pickedId, weekday } = state.view, meal = openMeal(), food = foodById(pickedId), any = pickedId === 'any';
  if (!pickedId) return `<div class="pad">${backBar('data-action="stopAdding"', esc(meal.name))}<h1>Aggiungi alimento</h1>${foodPicker(!!weekday)}</div>`;
  const guess = food ? guessPart(meal, food) : meal.parts.find(part => part.options.length > 1) ?? meal.parts[0];
  return `<div class="pad">${backBar('data-action="stopAdding"', 'Scegli un altro')}<h1>${any ? 'A scelta' : esc(food?.name)}</h1>
    <form class="card padded" style="margin-top:16px" data-form="addFood"><div class="grid2">
      ${any ? '' : `<label class="field">Quantità<input id="new-quantity" autocomplete="off" inputmode="decimal" placeholder="es. 200"></label>${choiceList('Unità', FOOD_UNITS.map(unit => [unit, unit]), 'g', 'name="new-unit"')}`}
      ${weekday ? choiceList('Parte del pasto', meal.parts.map(part => [part.id, part.name]), guess.id, 'name="new-part"') : ''}
      ${any ? '' : choiceList('Come', weekday ? [['add', 'In più'], ['or', 'In alternativa']] : [['new', 'Nuova scelta'], ['add', 'Insieme all\'ultima'], ['or', 'O, nell\'ultima']], weekday ? 'add' : 'new', 'name="new-how"')}</div>
      ${any ? '<p class="dim small" style="margin-top:12px">Nella Home vedrai tutte le possibilità di questa parte, con le quantità.</p>' : '<label class="field">Nota, facoltativa<input id="new-food-notes" autocomplete="off" maxlength="60" placeholder="es. al pesto"></label>'}
      <button class="main" style="margin-top:18px">Aggiungi</button></form></div>`;
}
// The component where this food already is, or one with foods of the same category
const guessPart = ({ parts }, food) => {
  const having = test => parts.find(part => part.options.some(option => option.foods.some(test)));
  return having(item => item.food_id === food.id) ?? having(item => foodById(item.food_id)?.category === food.category) ?? parts[0];
};
