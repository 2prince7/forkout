// Entry point: draws the current screen and reacts to taps and edits.
// Every button has data-action="name": the name matches a function in "actions".
import { state, resetView, activeProgram, openProgram, openDay, openItem, exerciseById, dayTitle } from './state.js';
import { $, readNumber, readMinutes, readLink, toMinutes, formatDuration, describeWeight, toast, hideToast, runUndo, videoLink } from './ui.js';
import * as db from './db.js';
import { loginScreen, login } from './screens/login.js';
import { homeScreen } from './screens/home.js';
import { programsScreen, itemSummary } from './screens/programs.js';
import { exercisesScreen, exerciseList } from './screens/exercises.js';
import { workoutScreen, workoutFooter, finishScreen, loadHtml, updateClocks } from './screens/workout.js';
import { settingsScreen, nameBadge } from './screens/settings.js';
import { historyScreen, pointAtChart } from './screens/history.js';
import { plansScreen } from './screens/plans.js';
import { foodsScreen, foodList } from './screens/foods.js';
import { dietControls } from './diet.js';
import { updateSidebar } from './sidebar.js';
import { readSelections, drawSelections } from './slide.js';
import { showChoice } from './dropdown.js';
import * as training from './workout.js';
import * as storage from './storage.js';
import { keepScreenOn } from './device.js';

const view = () => state.view;

// ---------- Rendering ----------
const SCREENS = { home: homeScreen, settings: settingsScreen, programs: programsScreen, exercises: exercisesScreen, history: historyScreen, workout: workoutScreen, finish: finishScreen, plans: plansScreen, foods: foodsScreen };
let lastPlace = '';
function render() {
  const place = [view().screen, view().dayId, view().picking, view().pickedId, state.workout?.index, state.section, view().dietDay, view().weekday, view().adding, !view().weekday && view().mealId].join();
  const scroll = place === lastPlace ? $('#screen').scrollTop : 0, selections = readSelections();
  $('#screen').innerHTML = !state.signedIn ? loginScreen() : SCREENS[view().screen]();
  $('#screen').scrollTop = scroll;
  lastPlace = place;
  updateSidebar();
  drawSelections(selections);
  const inWorkout = view().screen === 'workout';
  $('#workout-footer').hidden = !inWorkout;
  if (inWorkout) $('#workout-footer').innerHTML = workoutFooter();
  $('#splash').hidden = true;
  updateClocks(inWorkout);
  keepScreenOn(inWorkout);
}

// ---------- Deletions with undo ----------
// The row leaves the screen at once, but is deleted from the database
// only when the undo message is gone.
let pending = null;
function flushDelete() {
  if (!pending) return;
  clearTimeout(pending.timer);
  const { commit } = pending;
  pending = null;
  hideToast();
  commit();
}
function removeWithUndo(message, list, row, table) {
  flushDelete();
  const index = list.indexOf(row);
  list.splice(index, 1);
  pending = { commit: () => db.deleteRow(table, row.id), timer: setTimeout(flushDelete, 6000) };
  toast(message, () => {
    clearTimeout(pending?.timer);
    pending = null;
    list.splice(index, 0, row);
    render();
  });
}
document.addEventListener('visibilitychange', () => { if (document.hidden) flushDelete(); });

// ---------- Button actions ----------
const newId = () => crypto.randomUUID();
const move = (list, row, step) => {
  const from = list.indexOf(row), to = from + step;
  if (to < 0 || to >= list.length) return;
  list.splice(from, 1);
  list.splice(to, 0, row);
};

const actions = {
  undo: runUndo,
  logout() {
    if (state.workout) return toast('Prima termina l\'allenamento in corso');
    if (state.waiting) return toast('Prima invia gli allenamenti salvati su questo dispositivo');
    db.auth.signOut({ scope: 'local' });
  },
  retry() { start(); return false; }, // false = do not redraw now
  go({ id }) { Object.assign(view(), { screen: id, dayId: null, itemId: null, picking: false, pickedId: null, exerciseId: null, search: '', group: '', sessionId: null, allSessions: false, dietDay: null, partOpen: null, weekday: null, mealId: null, partId: null, adding: false, foodId: null }); if (id === 'history') loadHistory(); },
  chooseTheme({ id }) { window.theme.choose(id); },
  chooseDay({ id }) { view().todayId = id; },

  // History
  loadHistory() { loadHistory(); },
  openSession({ id }) { view().sessionId = view().sessionId === id ? null : id; },
  showAllSessions() { view().allSessions = true; },

  // Programs
  newProgram() {
    const program = { id: newId(), name: 'Nuova scheda', is_active: !activeProgram(), days: [] };
    state.programs.push(program);
    db.insertRow('program', { id: program.id, name: program.name, is_active: program.is_active });
    Object.assign(view(), { screen: 'programs', programId: program.id });
  },
  openProgram({ id }) { view().programId = id; },
  activate() {
    const program = openProgram();
    state.programs.forEach(p => { p.is_active = p === program; });
    state.nextDayId = null;
    view().todayId = null;
    db.activate('program', program.id);
    toast(`${program.name} è la scheda attiva`);
  },
  deleteProgram() {
    const program = openProgram();
    removeWithUndo(`${program.name} eliminata`, state.programs, program, 'program');
    view().programId = null;
  },

  // Days
  addDay() {
    const { id: program_id, days } = openProgram();
    const day = { id: newId(), name: 'Nuovo giorno', sort_order: (days.at(-1)?.sort_order ?? 0) + 1, exercises: [] };
    days.push(day);
    db.insertRow('program_day', { id: day.id, program_id, name: day.name, sort_order: day.sort_order });
    Object.assign(view(), { dayId: day.id, itemId: null });
  },
  openDay({ id }) { Object.assign(view(), { dayId: id, itemId: null }); },
  closeDay() { Object.assign(view(), { dayId: null, itemId: null }); },
  moveDay({ step }) {
    const { days } = openProgram();
    move(days, openDay(), +step);
    db.saveOrder('program_day', days);
  },
  deleteDay() {
    const day = openDay();
    removeWithUndo(`${dayTitle(day)} eliminato`, openProgram().days, day, 'program_day');
    Object.assign(view(), { dayId: null, itemId: null });
  },

  // Exercises of a day
  openItem({ id }) { view().itemId = view().itemId === id ? null : id; },
  startPicking() { Object.assign(view(), { picking: true, pickedId: null, search: '', group: '' }); },
  stopPicking() { view().pickedId ? view().pickedId = null : view().picking = false; },
  pick({ id }) { view().pickedId = id; },
  moveItem({ step }) {
    const { exercises } = openDay();
    move(exercises, openItem(), +step);
    db.saveOrder('program_exercise', exercises);
  },
  deleteItem() {
    const item = openItem();
    removeWithUndo(`${exerciseById(item.exercise_id).name} tolto dal giorno`, openDay().exercises, item, 'program_exercise');
    view().itemId = null;
  },
  addSet() {
    const item = openItem();
    item.sets.push({ ...item.sets.at(-1) });
    db.saveSets(item.id, item.sets);
  },
  removeSet({ set }) {
    const item = openItem();
    item.sets.splice(+set, 1);
    db.saveSets(item.id, item.sets);
  },

  // Catalog
  openExercise({ id }) { view().exerciseId = view().exerciseId === id ? null : id; },
  toggleArchive({ id }) {
    const exercise = exerciseById(id), before = exercise.archived_at;
    const set = value => { exercise.archived_at = value; db.updateRow('exercise', id, { archived_at: value }); };
    set(before ? null : new Date().toISOString());
    view().exerciseId = null;
    toast(`${exercise.name} ${before ? 'riattivato' : 'archiviato'}`, () => { set(before); render(); });
  },

  // Workout
  startWorkout({ id }) {
    flushDelete();
    training.startWorkout(activeProgram().days.find(d => d.id === id), state.userId);
    view().screen = 'workout';
  },
  resume() { state.workout.endedAt = null; view().screen = 'workout'; },
  selectSet({ set }) { training.openSet(+set); },
  closeSet: training.closeSet,
  resetSet: training.resetSet,
  step({ column, by }) {
    const set = training.currentSet(), { min, max } = PERFORMED[column];
    set[column] = Math.min(max, Math.max(min, Math.round((set[column] + +by) * 100) / 100));
  },
  addWeight({ by }) { training.currentSet().weight = +by; },
  completeSet() { afterSet(training.completeSet()); },
  startHold() {
    training.endRest();
    state.workout.hold = { startedAt: Date.now(), endsAt: Date.now() + training.currentSet().duration * 1000 };
  },
  stopHold() {
    training.currentSet().duration = Math.max(1, Math.round((Date.now() - state.workout.hold.startedAt) / 1000));
    afterSet(training.completeSet());
  },
  adjustRest({ by }) {
    const { rest } = state.workout;
    rest.endsAt += by * 1000;
    rest.length = Math.max(rest.length, (rest.endsAt - Date.now()) / 1000);
  },
  endRest() { training.endRest(); },
  shrinkRest() { state.workout.rest.small = true; },
  growRest() { state.workout.rest.small = false; },
  moveExercise({ step }) { training.goToExercise(+step); },
  nextOpen() {
    const { exercises, index } = state.workout;
    training.goToExercise(exercises.indexOf(training.nextExercise()) - index);
  },
  toggleInfo() { view().infoOpen = !view().infoOpen; },
  finish() {
    view().infoOpen = false;
    Object.assign(state.workout, { hold: null, rest: null, endedAt: Date.now() });
    view().screen = 'finish';
  },
  saveWorkout() {
    const finished = training.closeWorkout(), outbox = [...storage.readOutbox(), finished];
    storage.writeOutbox(outbox);
    Object.assign(view(), { screen: 'home', todayId: null });
    state.waiting = outbox.length;
    cacheData();
    sendWaiting().then(sent => { toast(sent ? 'Allenamento salvato' : 'Allenamento salvato su questo dispositivo'); render(); });
  },
  discardWorkout() {
    const discarded = state.workout;
    state.workout = null;
    view().screen = 'home';
    toast('Allenamento eliminato', () => { state.workout = discarded; view().screen = 'finish'; training.saveWorkout(); render(); });
  },
  sendWaiting() { sendWaiting().then(sent => { toast(sent ? 'Allenamenti inviati' : 'Ancora nessuna connessione'); if (view().screen === 'history') loadHistory(); render(); }); },
};

document.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled) return;
  const { action, ...data } = button.dataset;
  if (actions[action](data) === false) return;
  if (state.signedIn) training.saveWorkout();
  render();
});

// ---------- Edited fields ----------
// Saved as soon as you leave the field. An invalid value is reverted.
// The page is not redrawn here, or the phone keyboard would close.
const LIMITS = {
  reps_min: { min: 1, max: 999 }, reps_max: { min: 1, max: 999 },
  duration_sec: { min: 1, max: 7200 }, weight_kg: { min: 0, max: 999.99, integer: false },
};

const PERFORMED = { reps: { min: 0, max: 999 }, duration: { min: 1, max: 7200 }, weight: { min: 0, max: 999.99, integer: false } };

const fields = {
  performed(input) {
    const set = training.currentSet(), { column } = input.dataset, minutes = column === 'duration' && set.planned.duration > 60;
    const value = column === 'weight' && !input.value.trim() ? null : minutes ? readMinutes(input.value, PERFORMED.duration) : readNumber(input.value, PERFORMED[column]);
    if (value === undefined) return reject(input, minutes ? toMinutes(set.duration) : String(set[column] ?? '').replace('.', ','), 'Numero non valido');
    set[column] = value;
    training.saveWorkout();
    if (column === 'weight') $('#load').innerHTML = loadHtml();
    const start = $('[data-action=startHold]'); // missing while a done set is corrected
    if (column === 'duration' && start) start.textContent = `Avvia ${formatDuration(value)}`;
  },
  change(input) {
    state.workout.choices[input.dataset.key] = input.checked;
    training.saveWorkout();
    if ($('#change-all')) $('#change-all').checked = training.weightChanges().every(c => c.checked);
  },
  changeAll(input) {
    for (const box of document.querySelectorAll('[data-field=change]')) {
      box.checked = input.checked;
      state.workout.choices[box.dataset.key] = input.checked;
    }
    training.saveWorkout();
  },
  chartExercise(input) { view().chartId = input.value; render(); },
  async userName(input) {
    const before = state.userName, name = input.value.trim();
    const show = value => { state.userName = value; if ($('#shown-as')) { $('#shown-as').value = value; $('#name-badge').innerHTML = nameBadge(value); } };
    show(name);
    try { await db.saveUserName(name); } catch (error) {
      console.error(error);
      show(before);
      toast('Nome non salvato. Controlla la connessione e riprova.');
    }
  },
  programName(input) { rename(input, openProgram(), 'program'); },
  programNotes(input) {
    const program = openProgram();
    input.value = input.value.trim();
    program.notes = input.value || null;
    db.updateRow('program', program.id, { notes: program.notes });
  },
  dayName(input) { rename(input, openDay(), 'program_day'); },
  rest(input) {
    const item = openItem(), value = readNumber(input.value, { max: 3600 });
    if (value === undefined) return reject(input, item.rest_sec, 'Scrivi i secondi, da 0 a 3600');
    item.rest_sec = value;
    db.updateRow('program_exercise', item.id, { rest_sec: value });
    refreshItem(item);
  },
  set(input) {
    const item = openItem(), { column } = input.dataset, set = item.sets[input.dataset.set];
    const empty = input.value.trim() === '', optional = column === 'reps_max' || column === 'weight_kg', minutes = 'minutes' in input.dataset;
    let value = empty && optional ? null : (minutes ? readMinutes : readNumber)(input.value, LIMITS[column]);
    const show = value => minutes ? toMinutes(value) : String(value ?? '').replace('.', ','), old = show(set[column]);
    if (value === undefined) return reject(input, old, 'Numero non valido');
    if (column === 'reps_max' && value !== null && value < set.reps_min) return reject(input, old, 'Il massimo è più basso delle ripetizioni');
    if (column === 'reps_min' && set.reps_max !== null && value > set.reps_max) return reject(input, old, 'Supera il valore in "Fino a"');
    set[column] = value;
    input.value = show(value);
    db.saveSets(item.id, item.sets);
    refreshItem(item);
  },
  group(input) { view().group = input.value; refreshList(); },
  exercise(input) {
    const exercise = exerciseById(view().exerciseId), { column } = input.dataset;
    let value = input.value.trim();
    if (column === 'name') {
      if (!value) return reject(input, exercise.name, 'Il nome non può essere vuoto');
      if (nameTaken(value, exercise)) return reject(input, exercise.name, 'Esiste già un esercizio con questo nome');
    }
    if (column === 'video_url' && value) {
      value = readLink(value);
      if (!value) return reject(input, exercise.video_url ?? '', 'Il link non è valido');
      input.value = value;
    }
    exercise[column] = value || null;
    db.updateRow('exercise', exercise.id, { [column]: value || null });
  },
};

// The catalog on screen, exercises or foods
function refreshList() {
  const foods = $('#food-list');
  if (foods) foods.innerHTML = foodList('any' in foods.dataset);
  else $('#exercise-list').innerHTML = exerciseList();
}
const nameTaken = (name, except) => state.exercises.some(e => e !== except && e.name.toLowerCase() === name.toLowerCase());
function reject(input, oldValue, message) { input.value = oldValue; toast(message); }
function rename(input, row, table) {
  const name = input.value.trim();
  if (!name) return reject(input, row.name, 'Il nome non può essere vuoto');
  row.name = name;
  db.updateRow(table, row.id, { name });
}
function refreshItem(item) {
  $('#summary-' + item.id).textContent = itemSummary(item);
  $('#weight-' + item.id).textContent = describeWeight(item.sets);
}

// Keeps the button next to a video link in step with the text. An unchanged button
// is left in place: replacing it while it is being tapped would lose the tap.
function refreshVideo(input) {
  const field = input.closest('.video-field');
  if (!field) return;
  const button = field.querySelector('.video'), url = readLink(input.value);
  if (button?.getAttribute('href') === url) return;
  button?.remove();
  field.insertAdjacentHTML('beforeend', videoLink(url));
}

document.addEventListener('change', event => {
  showChoice(event.target);
  fields[event.target.dataset.field]?.(event.target);
  refreshVideo(event.target);
});
document.addEventListener('input', event => {
  refreshVideo(event.target);
  if (event.target.id !== 'search') return;
  view().search = event.target.value;
  refreshList();
});

// The chart follows the finger.
for (const type of ['pointerdown', 'pointermove'])
  document.addEventListener(type, event => { if (event.target.closest('#chart')) pointAtChart(event); });

// ---------- Forms ----------
const forms = {
  login,
  newExercise(form) {
    const name = $('#new-item').value.trim();
    if (!name) return toast('Scrivi il nome dell\'esercizio');
    if (nameTaken(name)) return toast('Esiste già un esercizio con questo nome');
    const videoText = $('#new-video').value.trim(), video_url = videoText ? readLink(videoText) : null;
    if (video_url === undefined) return toast('Il link del video non è valido');
    const row = { id: newId(), name, muscle_group: form.elements['new-group'].value, equipment: form.elements['new-equipment'].value, notes: $('#new-notes').value.trim() || null, video_url };
    state.exercises.push({ ...row, archived_at: null });
    db.insertRow('exercise', row);
    toast(`${name} aggiunto al catalogo`);
    render();
  },
  addItem(form) {
    const type = form.elements['new-type'].value, timed = type !== 'reps';
    const count = readNumber($('#new-count').value, { min: 1, max: 20 });
    const amount = (type === 'minutes' ? readMinutes : readNumber)($('#new-reps').value, timed ? LIMITS.duration_sec : LIMITS.reps_min);
    const maxText = timed ? '' : $('#new-reps-max').value.trim();
    const max = maxText ? readNumber(maxText, LIMITS.reps_max) : null;
    const weightText = $('#new-weight').value.trim();
    const weight = weightText ? readNumber(weightText, LIMITS.weight_kg) : null;
    const rest = readNumber($('#new-rest').value, { max: 3600 });
    if (count === undefined) return toast('Le serie vanno da 1 a 20');
    if (amount === undefined) return toast(timed ? 'Controlla la durata' : 'Controlla le ripetizioni');
    if (max === undefined || (max !== null && max < amount)) return toast('Controlla il valore in "Fino a"');
    if (weight === undefined) return toast('Controlla il peso');
    if (rest === undefined) return toast('Controlla il recupero');

    const day = openDay();
    const item = {
      id: newId(), exercise_id: view().pickedId, sort_order: (day.exercises.at(-1)?.sort_order ?? 0) + 1, rest_sec: rest,
      sets: Array.from({ length: count }, () => ({ reps_min: timed ? null : amount, reps_max: max, duration_sec: timed ? amount : null, weight_kg: weight })),
    };
    day.exercises.push(item);
    const { sets, ...row } = item;
    db.insertRow('program_exercise', { ...row, program_day_id: day.id });
    db.saveSets(item.id, sets);
    Object.assign(view(), { picking: false, pickedId: null, itemId: null });
    toast(`${exerciseById(item.exercise_id).name} aggiunto`);
    render();
  },
};
// The diet has its own file for what its buttons, fields and forms do
const diet = dietControls({ render, removeWithUndo, flushDelete, move, rename, reject });
Object.assign(actions, diet.actions);
Object.assign(fields, diet.fields);
Object.assign(forms, diet.forms);

document.addEventListener('submit', event => {
  event.preventDefault();
  forms[event.target.dataset.form]?.(event.target);
});

// ---------- Workout timers ----------
function afterSet(result) {
  if (result === 'finished') actions.finish();
}
setInterval(() => {
  const result = training.checkTimers(!!document.activeElement?.matches('input, textarea'));
  if (result) { afterSet(result); training.saveWorkout(); render(); }
  else updateClocks(state.signedIn && view().screen === 'workout');
}, 250);

// ---------- Sending finished workouts ----------
let sending = null;
function sendWaiting() {
  sending ??= sendAll().finally(() => { sending = null; });
  return sending;
}
async function sendAll() {
  try {
    for (const workout of storage.readOutbox().filter(w => w.userId === state.userId)) {
      await db.sendWorkout(workout);
      storage.writeOutbox(storage.readOutbox().filter(w => w.id !== workout.id));
    }
  } catch (error) { console.error(error); }
  state.waiting = storage.readOutbox().filter(w => w.userId === state.userId).length;
  return state.waiting === 0;
}
async function sendQuietly() {
  if (!state.signedIn || !state.waiting) return;
  if (await sendWaiting() && view().screen === 'home') render();
}
addEventListener('online', sendQuietly);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (view().screen === 'workout') keepScreenOn(true);
  showToday();
  sendQuietly();
});

// The app often stays open overnight: the diet moves on to the new day, even if another one was chosen the day before.
let lastDate = new Date().toDateString();
function showToday() {
  const date = new Date().toDateString();
  if (date === lastDate) return;
  lastDate = date;
  view().dietDay = null;
  if (state.signedIn && view().screen === 'home' && state.section === 'diet') render();
}

// ---------- History ----------
// Read every time the screen opens. Meanwhile, or without signal, the last one read stays visible.
async function loadHistory() {
  const { userId } = state;
  state.historyFailed = false;
  try {
    if (!navigator.onLine) throw new Error('No connection'); // no need to wait for the retries
    const history = await Promise.race([db.loadHistory(), failAfter(10000)]);
    if (state.userId === userId) state.history = history;
  } catch (error) {
    console.error(error);
    state.historyFailed = true;
    if (state.history) toast('Senza connessione: lo storico potrebbe non essere aggiornato');
  }
  if (view().screen === 'history') render();
}

// ---------- Startup ----------
const cacheData = () => {
  const { userId, exercises, programs, nextDayId, lastWorkout, foods, dietPlans } = state;
  storage.writeCache({ userId, exercises, programs, nextDayId, lastWorkout, foods, dietPlans });
};
db.onAllSaved(() => { if (!pending) cacheData(); });

const failAfter = ms => new Promise((_, fail) => setTimeout(fail, ms, new Error('Slow connection')));

// Sends what is waiting and downloads the data. If the signal is missing or
// too slow, the copy on the phone is used instead.
async function load() {
  const saved = storage.readCache(), copy = saved?.userId === state.userId ? saved : null;
  const download = (async () => {
    // until a finished workout is sent, the copy on the phone is more recent than the database
    if (!await sendWaiting() && copy) throw new Error('Workouts still to be sent');
    return db.loadAll();
  })();
  try {
    Object.assign(state, await (copy ? Promise.race([download, failAfter(6000)]) : download));
    cacheData();
  } catch (error) {
    download.catch(() => {});
    if (!copy) throw error;
    Object.assign(state, copy);
    toast('Senza connessione: vedi gli ultimi dati salvati');
  }
}
async function start() {
  if (state.workout) render(); // the workout in progress does not need the network
  else $('#splash').hidden = false;
  try {
    await load();
    render();
  } catch (error) {
    console.error(error);
    $('#splash').hidden = $('#sidebar').hidden = true;
    $('#screen').innerHTML = `<div class="pad"><h1>Dati non disponibili</h1><p style="margin:12px 0 18px">Non riesco a leggere i tuoi dati. Controlla la connessione e riprova.</p><button class="main" data-action="retry">Riprova</button></div>`;
  }
}

// When a save fails, reload from the database, so the screen always shows what is really saved.
db.onSaveError(async error => {
  console.error(error);
  await start();
  toast('Modifica non salvata. Controlla la connessione e riprova.');
});

db.auth.onAuthStateChange((event, session) => {
  const user = session?.user ?? (event === 'SIGNED_OUT' ? null : db.storedUser()), userId = user?.id ?? null;
  if (userId === state.userId && event !== 'INITIAL_SESSION') return; // e.g. automatic token refresh
  Object.assign(state, { userId, userName: user?.user_metadata?.name ?? '', userEmail: user?.email ?? '', signedIn: !!userId, exercises: [], programs: [], nextDayId: null, lastWorkout: null, history: null, foods: [], dietPlans: [], section: storage.readSection() });
  resetView();
  if (userId) {
    training.restoreWorkout(userId);
    if (state.workout) view().screen = state.workout.endedAt ? 'finish' : 'workout';
    state.waiting = storage.readOutbox().filter(w => w.userId === userId).length;
    // outside the callback: supabase-js does not accept other calls inside it
    setTimeout(start);
  } else {
    state.workout = null;
    if (event === 'SIGNED_OUT') storage.writeCache(null);
    render();
  }
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(error => console.error(error));
