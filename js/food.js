// Foods as text: icon, category, amount, and what can take the place of what is on the menu.
import { foodById } from './state.js';
import { esc, formatKg, readNumber } from './ui.js';

// The color is the category, the shape is the icon chosen in the catalog
const COLORS = { Carboidrati: '#d3ab14', Proteine: '#e5534b', Frutta: '#dc5c95', Verdure: '#4fae60', Grassi: '#f0952d', Bevande: '#7389a5' };
const SHAPES = {
  Cereali: '<path d="M12 21V8M12 8c-2-1.500-2-4 0-6 2 2 2 4.500 0 6zM12 13c-3 0-5-1.500-5-4.500 3 0 5 1.500 5 4.500zM12 13c3 0 5-1.500 5-4.500-3 0-5 1.500-5 4.500zM12 18.500c-3 0-5-1.500-5-4.500 3 0 5 1.500 5 4.500zM12 18.500c3 0 5-1.500 5-4.500-3 0-5 1.500-5 4.500z"/>',
  Carne: '<path d="M9.500 14.500C6.500 11 9 4 14.500 4 18 4 20 6 20 9.500c0 5.500-7 8-10.500 5zM9.500 14.500l-3.700 3.700M5.800 18.200a1.700 1.700 0 1 0-1.900 1.900 1.700 1.700 0 1 0 1.900-1.900"/>',
  Pesce: '<path d="M3 7.500c1.500 1.500 2.500 3 2.500 4.500S4.500 15 3 16.500M4.900 10.500C7.500 7.500 10 6 13 6c4 0 6.500 3 8 6-1.500 3-4 6-8 6-3 0-5.500-1.500-8.100-4.500M16.500 10.500v.1"/>',
  Uova: '<path d="M12 3c3.500 0 6.500 5.500 6.500 10a6.500 6.500 0 0 1-13 0C5.500 8.500 8.500 3 12 3z"/>',
  Legumi: '<path d="M4 6c0 8 6 14 14 14 1.500 0 2.500-1 2.500-2.500C13 17.500 7 11.500 6.500 4 5 3.500 4 4.500 4 6zM8 12.500l2.500-1.500M12 16.500l1.500-2.500"/>',
  Frutta: '<path d="M12 7.500c-2-1.500-7-1-7 5C5 17 8 21 10 21c1 0 1.300-.5 2-.5s1 .5 2 .5c2 0 5-4 5-8.500 0-6-5-6.500-7-5zM12 7.500C12 5 13 3.500 15 3"/>',
  Verdura: '<path d="M5 19C3 10 9 4 20 4c0 11-6 17-15 15zM5 19l8-8"/>',
  Goccia: '<path d="M12 3c3.500 4.500 6 7.500 6 11a6 6 0 0 1-12 0c0-3.500 2.500-6.500 6-11z"/>',
  Vasetto: '<path d="M6 8h12l-1.300 12.500H7.300zM5 4.500h14V8H5z"/>',
  Barretta: '<path d="M4 8h16v8H4zM9.300 8v8M14.700 8v8"/>',
  Tazza: '<path d="M4 9h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10.500h1.500a2.500 2.500 0 0 1 0 5H17M8 3v2.500M13 3v2.500"/>',
};
export const FOOD_CATEGORIES = Object.keys(COLORS), FOOD_ICONS = Object.keys(SHAPES);
export const FOOD_UNITS = ['g', 'ml', 'pezzi', 'cucchiai', 'tazze', 'bicchieri', 'scatolette', 'a volontà'];
const ONE = { cucchiai: 'cucchiaio', tazze: 'tazza', bicchieri: 'bicchiere', scatolette: 'scatoletta', pezzi: 'pezzo' };

export const foodIcon = food => `<span class="icon" style="--group:${COLORS[food?.category]}" aria-hidden="true"><svg viewBox="0 0 24 24">${SHAPES[food?.icon] ?? ''}</svg></span>`;
export const categoryTag = food => food ? `<span class="tag" style="--group:${COLORS[food.category]}">${esc(food.category)}</span>` : '';

export const lower = text => text && text[0].toLowerCase() + text.slice(1);
export const foodName = item => foodById(item.food_id)?.name ?? '';

// "200", "150–200", or empty
export const formatQuantity = item => item.quantity == null ? '' : formatKg(item.quantity) + (item.quantity_max == null ? '' : `–${formatKg(item.quantity_max)}`);
export const unitOf = item => item.quantity === 1 && item.quantity_max == null && ONE[item.unit] || item.unit;
// "200 g", "1 tazza", "a volontà". Pieces are just a number: "3" eggs
export function amount(item) {
  if (item.unit === 'a volontà') return item.unit;
  const quantity = formatQuantity(item);
  return quantity && item.unit !== 'pezzi' ? `${quantity} ${unitOf(item)}` : quantity;
}
// Reads "200" or "150-200". Empty = not given. Not valid → undefined.
export function readQuantity(text) {
  if (!text.trim()) return { quantity: null, quantity_max: null };
  const [from, to, ...rest] = text.split(/[-–]/).map(part => readNumber(part, { min: 0.01, max: 99999, integer: false }));
  if (rest.length || from === undefined || (/[-–]/.test(text) && !(to > from))) return undefined;
  return { quantity: from, quantity_max: to ?? null };
}

// "Riso o pasta o gnocchi, macinato magro"
export const inWords = items => items.map((item, i) => (i ? item.is_alternative ? ' o ' : ', ' : '') + (i ? lower(foodName(item)) : foodName(item))).join('');

// The foods of a menu meal, component by component. A component without foods is left out.
// "any" = to be chosen at the moment among all the options.
export const menuParts = (meal, menu) => meal.parts.map(part => {
  const foods = (menu?.foods ?? []).filter(item => item.meal_component_id === part.id);
  return { part, foods, any: foods.length > 0 && foods.every(item => !item.food_id) };
}).filter(({ foods }) => foods.length);

export function menuInWords(meal, menu, only) {
  if (menu?.is_free) return menu.notes || 'Libero';
  const texts = menuParts(meal, menu).slice(0, only).map(({ part, foods, any }) => any ? `${part.name} a scelta` : inWords(foods));
  return texts.map((text, i) => i ? lower(text) : text).join(', ') || 'Ancora vuoto';
}

// The options of a component, without the one already on the menu.
// Single foods with the same amount, note and icon share a line, or meat and fish would fill the screen.
export function substitutions(part, { foods, any }) {
  const key = item => item.food_id + amount(item), here = any ? [] : foods.map(key), oneChoice = foods.slice(1).every(item => item.is_alternative);
  const already = option => !any && option.foods.every(item => here.includes(key(item))) && (oneChoice || option.foods.length === foods.length);
  const lines = [];
  for (const option of part.options) {
    if (!option.foods.length || already(option)) continue;
    if (option.foods.length > 1) { lines.push({ foods: option.foods }); continue; }
    const [item] = option.foods, id = [amount(item), item.notes, foodById(item.food_id)?.icon].join();
    const twin = lines.find(line => line.id === id);
    if (twin) twin.names.push(lower(foodName(item)));
    else lines.push({ id, item, names: [foodName(item)] });
  }
  return lines.map(({ foods: together, item, names }) => `<li>${together
    ? together.map(one => line((one.is_alternative ? 'o ' : '') + (one.is_alternative ? lower(foodName(one)) : foodName(one)), one)).join('')
    : line(names.join(', '), item)}</li>`).join('');
}
const line = (text, item) => `<span class="line"><span><b>${esc(text)}</b>${item.notes ? `<span class="dim small">${esc(item.notes)}</span>` : ''}</span><span class="num">${esc(amount(item))}</span></span>`;
