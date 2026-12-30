// What the buttons, fields and forms of the diet do. app.js adds these to its own.
import { state, activeDietPlan, openDietPlan, openMeal, openPart, menuOf, foodById, WEEKDAYS } from './state.js';
import { foodName, formatQuantity, readQuantity, lower } from './food.js';
import { $, toast } from './ui.js';
import * as db from './db.js';
import * as storage from './storage.js';

const view = () => state.view;
const newId = () => crypto.randomUUID();
const closed = { weekday: null, mealId: null, partId: null, adding: false, pickedId: null, search: '', group: '' };

// "app" holds what app.js shares: render, removeWithUndo, flushDelete, move, rename, reject
export function dietControls(app) {
  // The menu of the open meal. A meal still without one gets it here, and it is saved with the first change.
  function openMenu(meal = openMeal(), weekday = view().weekday) {
    let menu = menuOf(meal, weekday);
    if (!menu) meal.menu.push(menu = { id: newId(), plan_meal_id: meal.id, weekday, is_free: false, notes: null, foods: [] });
    return menu;
  }
  // Foods of a component that has been removed must not be sent again
  const saveMenu = (meals, weekday = view().weekday) => db.saveMenu(meals.map(meal => {
    const menu = openMenu(meal, weekday), order = meal.parts.map(part => part.id);
    menu.foods = menu.foods.filter(item => order.includes(item.meal_component_id)).sort((a, b) => order.indexOf(a.meal_component_id) - order.indexOf(b.meal_component_id));
    return menu;
  }));

  // Changes a menu or a component, saves it, and puts it back as it was with "Annulla"
  function change(targets, message, edit, save) {
    app.flushDelete();
    const before = targets.map(target => structuredClone(target));
    edit();
    save();
    toast(message, () => { targets.forEach((target, i) => Object.assign(target, before[i])); save(); app.render(); });
  }

  const openItem = id => view().weekday ? openMenu().foods.find(item => item.id === id) : openPart().options.flatMap(option => option.foods).find(item => item.id === id);
  // When the first of some alternatives goes, the next one takes its place
  function takeOut(foods, item) {
    const next = foods[foods.indexOf(item) + 1];
    if (next && !item.is_alternative && next.meal_component_id === item.meal_component_id) next.is_alternative = false;
    return foods.filter(food => food !== item);
  }

  const nameTaken = (name, except) => state.foods.some(food => food !== except && food.name.toLowerCase() === name.toLowerCase());
  const saveNotes = (input, row, table) => {
    input.value = input.value.trim();
    row.notes = input.value || null;
    db.updateRow(table, row.id, { notes: row.notes });
  };

  const actions = {
    chooseSection({ id }) { state.section = id; storage.writeSection(id); },
    chooseWeekday({ id }) { Object.assign(view(), { dietDay: +id, partOpen: null }); },
    openChoices({ id }) { view().partOpen = view().partOpen === id ? null : id; },

    // Plans
    newPlan() {
      const plan = { id: newId(), name: 'Nuovo piano', notes: null, is_active: !activeDietPlan() };
      const part = (name, i) => ({ id: newId(), name, sort_order: i + 1, options: [] });
      plan.meals = ['Colazione', 'Spuntino mattina', 'Pranzo', 'Spuntino pomeriggio', 'Cena'].map((name, i) => ({ id: newId(), name, notes: null, sort_order: i + 1, menu: [],
        parts: ['Pranzo', 'Cena'].includes(name) ? ['Carboidrati', 'Proteine', 'Verdure', 'Condimento'].map(part) : [part(name.split(' ')[0], 0)] }));
      state.dietPlans.push(plan);
      db.insertRow('diet_plan', { id: plan.id, name: plan.name, is_active: plan.is_active });
      db.insertRow('plan_meal', plan.meals.map(({ id, name, sort_order }) => ({ id, diet_plan_id: plan.id, name, sort_order })));
      db.insertRow('meal_component', plan.meals.flatMap(meal => meal.parts.map(({ id, name, sort_order }) => ({ id, plan_meal_id: meal.id, name, sort_order }))));
      Object.assign(view(), closed, { screen: 'plans', planId: plan.id, planTab: 'meals' });
    },
    openPlan({ id }) { view().planId = id; },
    choosePlanTab({ id }) { view().planTab = id; },
    activatePlan() {
      const plan = openDietPlan();
      state.dietPlans.forEach(p => { p.is_active = p === plan; });
      db.activate('diet_plan', plan.id);
      toast(`${plan.name} è il piano attivo`);
    },
    deletePlan() {
      const plan = openDietPlan();
      app.removeWithUndo(`${plan.name} eliminato`, state.dietPlans, plan, 'diet_plan');
      view().planId = null;
    },
    closePlanPage() { Object.assign(view(), closed); },

    // The menu of a day
    openWeekday({ id }) { Object.assign(view(), closed, { weekday: +id }); },
    toggleMenuMeal({ id }) { view().mealId = view().mealId === id ? null : id; },
    setFree({ id }) {
      const menu = openMenu();
      if (menu.is_free === !!id) return;
      app.flushDelete();
      menu.is_free = !!id;
      saveMenu([openMeal()]);
    },

    // The meals and their components
    openMeal({ id }) {
      Object.assign(view(), closed, { mealId: id });
      const { parts } = openMeal();
      if (parts.length === 1) view().partId = parts[0].id;
    },
    addMeal() {
      const plan = openDietPlan(), sort_order = (plan.meals.at(-1)?.sort_order ?? 0) + 1, part = { id: newId(), name: 'Alimenti', sort_order: 1, options: [] };
      const meal = { id: newId(), name: 'Nuovo pasto', notes: null, sort_order, parts: [part], menu: [] };
      plan.meals.push(meal);
      db.insertRow('plan_meal', { id: meal.id, diet_plan_id: plan.id, name: meal.name, sort_order });
      db.insertRow('meal_component', { id: part.id, plan_meal_id: meal.id, name: part.name, sort_order: 1 });
      Object.assign(view(), closed, { mealId: meal.id });
    },
    moveMeal({ step }) {
      const { meals } = openDietPlan();
      app.move(meals, openMeal(), +step);
      db.saveOrder('plan_meal', meals);
    },
    deleteMeal() {
      const meal = openMeal();
      app.removeWithUndo(`${meal.name} eliminato`, openDietPlan().meals, meal, 'plan_meal');
      Object.assign(view(), closed);
    },
    togglePart({ id }) { view().partId = view().partId === id ? null : id; },
    addPart() {
      const meal = openMeal(), part = { id: newId(), name: 'Nuova parte', sort_order: (meal.parts.at(-1)?.sort_order ?? 0) + 1, options: [] };
      meal.parts.push(part);
      db.insertRow('meal_component', { id: part.id, plan_meal_id: meal.id, name: part.name, sort_order: part.sort_order });
      view().partId = part.id;
    },
    deletePart() {
      const part = openPart();
      app.removeWithUndo(`${part.name}: parte tolta`, openMeal().parts, part, 'meal_component');
      view().partId = null;
    },

    // Foods of a menu or of a component
    startAdding() {
      if (!openMeal().parts.length) return toast('Prima aggiungi una parte a questo pasto, in "Pasti e sostituzioni"');
      Object.assign(view(), { adding: true, pickedId: null, search: '', group: '' });
    },
    stopAdding() { view().pickedId ? view().pickedId = null : view().adding = false; },
    pickFood({ id }) { view().pickedId = id; },
    removeFood({ id }) {
      const item = openItem(id), message = `${foodName(item) || 'Scelta'}: tolto`;
      if (view().weekday) {
        const meal = openMeal(), menu = openMenu();
        return change([menu], message, () => { menu.foods = takeOut(menu.foods, item); }, () => saveMenu([meal], menu.weekday));
      }
      const part = openPart(), option = part.options.find(o => o.foods.includes(item));
      change([part], message, () => {
        option.foods = takeOut(option.foods, item);
        part.options = part.options.filter(o => o.foods.length);
      }, () => db.savePart(part));
    },

    // Catalog
    openFood({ id }) { view().foodId = view().foodId === id ? null : id; },
    toggleFoodArchive({ id }) {
      const food = foodById(id), before = food.archived_at;
      const set = value => { food.archived_at = value; db.updateRow('food', id, { archived_at: value }); };
      set(before ? null : new Date().toISOString());
      view().foodId = null;
      toast(`${food.name}: ${before ? 'riattivato' : 'archiviato'}`, () => { set(before); app.render(); });
    },
  };

  const fields = {
    planName(input) { app.rename(input, openDietPlan(), 'diet_plan'); },
    planNotes(input) { saveNotes(input, openDietPlan(), 'diet_plan'); },
    mealName(input) { app.rename(input, openMeal(), 'plan_meal'); },
    mealNotes(input) { saveNotes(input, openMeal(), 'plan_meal'); },
    partName(input) { app.rename(input, openPart(), 'meal_component'); },
    freeNotes(input) { saveNotes(input, openMenu(), 'menu_meal'); },
    quantity(input) {
      const item = openItem(input.dataset.id), value = readQuantity(input.value);
      if (!value) return app.reject(input, formatQuantity(item), 'Scrivi un numero, o due come 150-200');
      Object.assign(item, value);
      input.value = formatQuantity(item);
      db.updateRow(view().weekday ? 'menu_food' : 'option_food', item.id, value);
    },
    copyDay(input) {
      if (!input.value) return;
      const { weekday } = view(), { meals } = openDietPlan(), menus = meals.map(meal => openMenu(meal));
      change(menus, `${WEEKDAYS[input.value - 1]} copiato in ${lower(WEEKDAYS[weekday - 1])}`, () => meals.forEach((meal, i) => {
        const { is_free = false, notes = null, foods = [] } = menuOf(meal, +input.value) ?? {};
        Object.assign(menus[i], { is_free, notes, foods: foods.map(item => ({ ...item, id: newId() })) });
      }), () => meals.length && saveMenu(meals, weekday));
      app.render();
    },
    food(input) {
      const food = foodById(view().foodId), { column } = input.dataset, value = input.value.trim();
      if (column === 'name' && !value) return app.reject(input, food.name, 'Il nome non può essere vuoto');
      if (column === 'name' && nameTaken(value, food)) return app.reject(input, food.name, 'Esiste già un alimento con questo nome');
      food[column] = value;
      db.updateRow('food', food.id, { [column]: value });
      if (column !== 'name') app.render(); // new color or shape
    },
  };

  const forms = {
    addFood(form) {
      const chosen = name => form.elements[name]?.value, { pickedId, weekday } = view(), meal = openMeal();
      const how = chosen('new-how'), unit = chosen('new-unit') ?? 'g', typed = $('#new-quantity')?.value ?? '';
      const quantity = readQuantity(unit === 'a volontà' ? '' : typed);
      if (!quantity) return toast('Scrivi un numero, o due come 150-200');
      app.flushDelete();
      const item = { id: newId(), food_id: pickedId === 'any' ? null : pickedId, is_alternative: how === 'or', ...quantity, unit, notes: $('#new-food-notes')?.value.trim() || null };
      if (weekday) {
        const menu = openMenu(), partId = chosen('new-part'), same = menu.foods.filter(f => f.meal_component_id === partId);
        // "a scelta" and a food exclude each other
        const kept = same.filter(f => f.food_id && item.food_id);
        if (!kept.length) item.is_alternative = false;
        menu.foods = [...menu.foods.filter(f => !same.includes(f)), ...kept, { ...item, meal_component_id: partId }];
        saveMenu([meal]);
      } else {
        const part = openPart();
        if (how === 'new' || !part.options.length) { part.options.push({ id: newId(), foods: [] }); item.is_alternative = false; }
        part.options.at(-1).foods.push(item);
        db.savePart(part);
      }
      Object.assign(view(), { adding: false, pickedId: null });
      toast(`${foodById(item.food_id)?.name ?? 'Scelta'}: aggiunto`);
      app.render();
    },
    newFood(form) {
      const name = $('#new-food').value.trim();
      if (!name) return toast('Scrivi il nome dell\'alimento');
      if (nameTaken(name)) return toast('Esiste già un alimento con questo nome');
      const row = { id: newId(), name, category: form.elements['new-category'].value, icon: form.elements['new-icon'].value };
      state.foods.push({ ...row, archived_at: null });
      db.insertRow('food', row);
      toast(`${name} aggiunto al catalogo`);
      app.render();
    },
  };
  return { actions, fields, forms };
}
