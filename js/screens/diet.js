// The Diet side of the Home: what to eat today, or on another day of the week.
import { state, activeDietPlan, foodById, menuOf, today, WEEKDAYS } from '../state.js';
import { foodIcon, categoryTag, foodName, amount, menuParts, substitutions } from '../food.js';
import { esc } from '../ui.js';

export function dietHome(gear) {
  const plan = activeDietPlan();
  if (!plan) return `<div class="hero">${gear}<h1>${state.dietPlans.length ? 'Nessun piano attivo' : 'Crea il tuo piano'}</h1></div>
    <div class="pad"><p>Qui troverai i pasti di ogni giorno, con le quantità e le sostituzioni.</p>
      <button class="main" style="margin-top:18px" data-action="${state.dietPlans.length ? 'go' : 'newPlan'}" data-id="plans">${state.dietPlans.length ? 'Apri i piani' : 'Crea piano'}</button></div>`;
  const day = state.view.dietDay ?? today();
  return `<div class="hero">${gear}<p>${day === today() ? 'Oggi' : 'Hai scelto:'}</p><h1>${WEEKDAYS[day - 1]}</h1><p class="small">${esc(plan.name)}</p>
      <div class="day-switch week">${WEEKDAYS.map((name, i) => `<button data-action="chooseWeekday" data-id="${i + 1}" aria-pressed="${i + 1 === day}" aria-label="${name}">${name[0]}</button>`).join('')}</div></div>
    <div class="pad"><div class="meals">${plan.meals.map(meal => mealCard(meal, menuOf(meal, day))).join('')}</div><p class="dim small foot">Pesi a crudo, se non indicato</p></div>`;
}

function mealCard(meal, menu) {
  const content = menu?.is_free ? `<div class="part-row"><b>${esc(menu.notes || 'Libero')}</b></div>`
    : menuParts(meal, menu).map(entry => partRow(meal, entry)).join('') || '<div class="part-row dim">Niente in questo pasto.</div>';
  return `<section class="rows meal"><div class="meal-name"><h3>${esc(meal.name)}</h3>${meal.notes ? `<span class="dim small">${esc(meal.notes)}</span>` : ''}</div>${content}</section>`;
}

// A tap on a component shows what can take its place. Only to read: the plan does not change.
function partRow(meal, entry) {
  const { part, foods, any } = entry, choices = substitutions(part, entry), open = !!choices && state.view.partOpen === part.id;
  const lines = `<span class="lines">${any ? anyLine(part) : foods.map(foodLine).join('')}</span><span class="fold-arrow ${choices ? '' : 'none'}" aria-hidden="true">›</span>`;
  return `<div class="part">${choices ? `<button class="part-row" data-action="openChoices" data-id="${part.id}" aria-expanded="${open}">${lines}</button>` : `<div class="part-row">${lines}</div>`}
    ${open ? `<div class="choices"><p class="dim small">${any ? 'Scegli tra' : 'Al suo posto'}</p><ul>${choices}</ul></div>` : ''}</div>`;
}

const foodLine = item => {
  const food = foodById(item.food_id);
  return `${item.is_alternative ? '<span class="or dim small">oppure</span>' : ''}<span class="food-line">${foodIcon(food)}
    <span class="what"><b>${esc(foodName(item))}</b><span class="about">${categoryTag(food)}${item.notes ? `<span class="dim small">${esc(item.notes)}</span>` : ''}</span></span><span class="num">${esc(amount(item))}</span></span>`;
};
const anyLine = part => `<span class="food-line">${foodIcon(foodById(part.options[0]?.foods[0]?.food_id))}<span class="what"><b>${esc(part.name)} a scelta</b><span class="dim small">Tocca per vedere le quantità</span></span></span>`;
