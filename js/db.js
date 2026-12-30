// All communication with Supabase lives in this file.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { detectSessionInUrl: false } });
export const auth = client.auth;

// supabase-js returns errors instead of throwing them. Here they become exceptions.
async function run(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

// supabase-js keeps the login here. Without signal it cannot renew an expired
// token and reports "no session", even if the user is still logged in.
export function storedUser() {
  try { return JSON.parse(localStorage.getItem(`sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`))?.user ?? null; } catch { return null; }
}

// The name belongs to the account, so it is the same on every device.
export async function saveUserName(name) {
  const { error } = await auth.updateUser({ data: { name } });
  if (error) throw error;
}

const byOrder = (a, b) => a.sort_order - b.sort_order;
const AMOUNT = 'sort_order, is_alternative, quantity, quantity_max, unit, notes';

// Loads the catalogs, the programs and the diet plans. Programs arrive already nested:
// program → program_day → program_exercise → program_set
export async function loadAll() {
  const [exercises, programs, next, last, foods, dietPlans] = await Promise.all([
    run(client.from('exercise').select('id, name, muscle_group, equipment, notes, video_url, archived_at')),
    run(client.from('program').select(`id, name, notes, is_active, created_at,
      days:program_day(id, name, sort_order,
        exercises:program_exercise(id, exercise_id, sort_order, rest_sec,
          sets:program_set(set_number, reps_min, reps_max, duration_sec, weight_kg)))`).order('created_at')),
    run(client.rpc('next_program_day', {}, { get: true }).maybeSingle()),
    run(client.from('workout_session').select('started_at, day:program_day(id, name)').not('ended_at', 'is', null).order('started_at', { ascending: false }).limit(1).maybeSingle()),
    run(client.from('food').select('id, name, category, icon, archived_at')),
    run(client.from('diet_plan').select(`id, name, notes, is_active,
      meals:plan_meal(id, name, notes, sort_order,
        parts:meal_component(id, name, sort_order, options:component_option(id, sort_order, foods:option_food(id, food_id, ${AMOUNT}))),
        menu:menu_meal(id, plan_meal_id, weekday, is_free, notes, foods:menu_food(id, meal_component_id, food_id, ${AMOUNT})))`).order('created_at').order('name')),
  ]);
  for (const meal of dietPlans.flatMap(plan => plan.meals.sort(byOrder))) {
    for (const part of meal.parts.sort(byOrder)) for (const option of part.options.sort(byOrder)) option.foods.sort(byOrder);
    for (const menu of meal.menu) menu.foods.sort(byOrder);
  }
  for (const program of programs) {
    program.days.sort(byOrder);
    for (const day of program.days) {
      day.exercises.sort(byOrder);
      for (const item of day.exercises) item.sets.sort((a, b) => a.set_number - b.set_number);
    }
  }
  return { exercises, programs, foods, dietPlans, nextDayId: next?.id ?? null, lastWorkout: last && { dayId: last.day?.id, name: last.day?.name, startedAt: Date.parse(last.started_at) } };
}

// Finished workouts, the latest first: session → exercises in the order they were done → sets
export async function loadHistory() {
  const sessions = await run(client.from('workout_session').select(`id, started_at, ended_at, day:program_day(id, name),
    sets:workout_set(exercise_id, set_number, reps, duration_sec, weight_kg, performed_at)`)
    .not('ended_at', 'is', null).order('started_at', { ascending: false }).limit(300));
  return sessions.map(({ id, started_at, ended_at, day, sets }) => {
    const exercises = new Map(), startedAt = Date.parse(started_at);
    for (const set of sets.sort((a, b) => Date.parse(a.performed_at) - Date.parse(b.performed_at))) {
      if (!exercises.has(set.exercise_id)) exercises.set(set.exercise_id, { id: set.exercise_id, sets: [] });
      exercises.get(set.exercise_id).sets.push(set);
    }
    for (const exercise of exercises.values()) exercise.sets.sort((a, b) => a.set_number - b.set_number);
    return { id, dayId: day?.id, name: day?.name, startedAt, minutes: Math.max(1, Math.round((Date.parse(ended_at) - startedAt) / 60000)), exercises: [...exercises.values()] };
  });
}

// ---------- Saves ----------
// Queued one after the other, so they arrive in the order they were made.
let queue = Promise.resolve();
let saving = 0;
let onError = () => {}, onSaved = () => {};
export const onSaveError = handler => { onError = handler; };
export const onAllSaved = handler => { onSaved = handler; }; // the queue is empty and nothing failed
function save(job) {
  saving++;
  queue = queue.then(job).then(() => { if (--saving === 0) onSaved(); }, error => { saving--; return onError(error); });
  return queue;
}

export const insertRow = (table, row) => save(() => run(client.from(table).insert(row)));
export const updateRow = (table, id, changes) => save(() => run(client.from(table).update(changes).eq('id', id)));
export const deleteRow = (table, id) => save(() => run(client.from(table).delete().eq('id', id)));

// Rewrites the sets of an exercise and removes the extra ones.
export const saveSets = (programExerciseId, sets) => {
  const rows = sets.map((s, i) => ({
    program_exercise_id: programExerciseId, set_number: i + 1,
    reps_min: s.reps_min, reps_max: s.reps_max, duration_sec: s.duration_sec, weight_kg: s.weight_kg,
  }));
  return save(async () => {
    await run(client.from('program_set').upsert(rows, { onConflict: 'program_exercise_id,set_number' }));
    await run(client.from('program_set').delete().eq('program_exercise_id', programExerciseId).gt('set_number', rows.length));
  });
};

// Saves the new position of the rows that moved, and only those.
export const saveOrder = (table, list) => {
  const moved = [];
  list.forEach((row, i) => { if (row.sort_order !== i + 1) { row.sort_order = i + 1; moved.push([row.id, i + 1]); } });
  return save(() => Promise.all(moved.map(([id, sort_order]) => run(client.from(table).update({ sort_order }).eq('id', id)))));
};

// The database allows one active program, and one active diet plan: turn the other off first, then this one on.
export const activate = (table, id) => save(async () => {
  await run(client.from(table).update({ is_active: false }).eq('is_active', true));
  await run(client.from(table).update({ is_active: true }).eq('id', id));
});

// ---------- Diet ----------
// Writes the rows as they are on screen, then removes the ones no longer there. Never the other way around:
// if the signal drops halfway nothing is lost.
async function replaceRows(table, parentColumn, parentIds, rows) {
  if (rows.length) await run(client.from(table).upsert(rows));
  let extra = client.from(table).delete().in(parentColumn, parentIds);
  if (rows.length) extra = extra.not('id', 'in', `(${rows.map(row => row.id).join()})`);
  await run(extra);
}
const amountRow = ({ id, food_id, is_alternative, quantity, quantity_max, unit, notes }, i) => ({ id, food_id, sort_order: i + 1, is_alternative, quantity, quantity_max, unit, notes });

// The menus of one or more meals of a day, with their foods
export function saveMenu(menus) {
  const meals = menus.map(({ id, plan_meal_id, weekday, is_free, notes }) => ({ id, plan_meal_id, weekday, is_free, notes }));
  const foods = menus.flatMap(menu => menu.foods.map((item, i) => ({ ...amountRow(item, i), menu_meal_id: menu.id, meal_component_id: item.meal_component_id })));
  return save(async () => {
    await run(client.from('menu_meal').upsert(meals));
    await replaceRows('menu_food', 'menu_meal_id', meals.map(meal => meal.id), foods);
  });
}
// The options of a component, with their foods
export function savePart(part) {
  const options = part.options.map(({ id }, i) => ({ id, meal_component_id: part.id, sort_order: i + 1 }));
  const foods = part.options.flatMap(option => option.foods.map((item, i) => ({ ...amountRow(item, i), component_option_id: option.id })));
  return save(async () => {
    await replaceRows('component_option', 'meal_component_id', [part.id], options);
    if (options.length) await replaceRows('option_food', 'component_option_id', options.map(option => option.id), foods);
  });
}

// ---------- Finished workouts ----------
// Every step can be repeated safely: if the signal drops halfway, the next try completes it.
export async function sendWorkout(w) {
  const itemIds = [...new Set(w.sets.map(s => s.itemId))], iso = time => new Date(time).toISOString();
  // days and exercises may have been removed from the program in the meantime
  const [days, items] = await Promise.all([
    run(client.from('program_day').select('id').eq('id', w.dayId)),
    run(client.from('program_exercise').select('id, sets:program_set(id, set_number)').in('id', itemIds)),
  ]);
  const existing = new Map(items.map(item => [item.id, item.sets]));
  await run(client.from('workout_session').upsert({
    id: w.id, program_day_id: days.length ? w.dayId : null, session_date: localDate(w.startedAt), started_at: iso(w.startedAt), ended_at: iso(w.endedAt),
  }));
  await run(client.from('workout_set').upsert(w.sets.map(s => ({
    workout_session_id: w.id, program_exercise_id: existing.has(s.itemId) ? s.itemId : null, exercise_id: s.exerciseId, set_number: s.number,
    reps: s.reps, duration_sec: s.duration, weight_kg: s.weight, rest_sec: s.restTaken, performed_at: iso(s.doneAt),
  })), { onConflict: 'workout_session_id,exercise_id,set_number' }));
  const confirmed = w.confirmed.map(([itemId, number]) => existing.get(itemId)?.find(s => s.set_number === number)?.id).filter(Boolean);
  await run(client.rpc('end_workout_session', { p_session_id: w.id, p_confirmed_set_ids: confirmed }));
}
function localDate(time) {
  const d = new Date(time);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
}
