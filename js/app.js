// Punto di partenza: disegna la schermata giusta e reagisce a tocchi e modifiche.
// Ogni pulsante ha data-action="nome": il nome corrisponde a una funzione in "actions".
import { state, resetView, activeProgram, openProgram, openDay, openItem, exerciseById } from './state.js';
import { $, readNumber, describeWeight, toast, hideToast, runUndo } from './ui.js';
import * as db from './db.js';
import { loginScreen, login } from './screens/login.js';
import { todayScreen } from './screens/today.js';
import { programsScreen, itemSummary } from './screens/programs.js';
import { exerciseList } from './screens/exercises.js';

const view = () => state.view;

// ---------- Disegno ----------
const TABS = [
  ['today', 'Oggi', '<path d="M2 12h20M6 6v12M18 6v12M3 9v6M21 9v6"/>'],
  ['programs', 'Schede', '<path d="M5 3h14v18H5zM9 8h6M9 12h6M9 16h4"/>'],
];
let lastPlace = '';
function render() {
  const place = [view().screen, view().segment, view().dayId, view().picking, view().pickedId].join();
  const scroll = place === lastPlace ? $('#screen').scrollTop : 0;
  $('#screen').innerHTML = !state.signedIn ? loginScreen() : view().screen === 'today' ? todayScreen() : programsScreen();
  $('#screen').scrollTop = scroll;
  lastPlace = place;
  $('#nav').hidden = !state.signedIn;
  $('#nav').innerHTML = TABS.map(([id, label, icon]) =>
    `<button data-action="go" data-id="${id}" ${view().screen === id ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>${label}</button>`).join('');
}

// ---------- Eliminazioni con "Annulla" ----------
// La riga sparisce subito dallo schermo, ma dal database viene tolta solo
// quando il messaggio "Annulla" non serve più.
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

// ---------- Azioni dei pulsanti ----------
const newId = () => crypto.randomUUID();
const move = (list, row, step) => {
  const from = list.indexOf(row), to = from + step;
  if (to < 0 || to >= list.length) return;
  list.splice(from, 1);
  list.splice(to, 0, row);
};

const actions = {
  undo: runUndo,
  logout: () => db.auth.signOut({ scope: 'local' }),
  retry() { start(); return false; }, // false = non ridisegnare adesso
  go({ id }) { Object.assign(view(), { screen: id, dayId: null, itemId: null, picking: false, pickedId: null, exerciseId: null, search: '', group: '' }); },
  segment({ id }) { Object.assign(view(), { segment: id, exerciseId: null, search: '', group: '' }); },
  chooseToday({ id }) { view().todayId = id; },

  // Schede
  newProgram() {
    const program = { id: newId(), name: 'Nuova scheda', is_active: !activeProgram(), days: [] };
    state.programs.push(program);
    db.insertRow('program', { id: program.id, name: program.name, is_active: program.is_active });
    Object.assign(view(), { screen: 'programs', segment: 'programs', programId: program.id });
  },
  openProgram({ id }) { view().programId = id; },
  activate() {
    const program = openProgram();
    state.programs.forEach(p => { p.is_active = p === program; });
    state.nextDayId = null;
    view().todayId = null;
    db.activateProgram(program.id);
    toast(`${program.name} è la scheda attiva`);
  },
  deleteProgram() {
    const program = openProgram();
    removeWithUndo(`${program.name} eliminata`, state.programs, program, 'program');
    view().programId = null;
  },

  // Giorni
  addDay() {
    const { id: program_id, days } = openProgram();
    const day = { id: newId(), name: `${String.fromCharCode(65 + days.length % 26)} – Nuovo giorno`, sort_order: (days.at(-1)?.sort_order ?? 0) + 1, exercises: [] };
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
    removeWithUndo(`${day.name} eliminato`, openProgram().days, day, 'program_day');
    Object.assign(view(), { dayId: null, itemId: null });
  },

  // Esercizi del giorno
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

  // Catalogo
  openExercise({ id }) { view().exerciseId = view().exerciseId === id ? null : id; },
  toggleArchive({ id }) {
    const exercise = exerciseById(id), before = exercise.archived_at;
    const set = value => { exercise.archived_at = value; db.updateRow('exercise', id, { archived_at: value }); };
    set(before ? null : new Date().toISOString());
    view().exerciseId = null;
    toast(`${exercise.name} ${before ? 'riattivato' : 'archiviato'}`, () => { set(before); render(); });
  },
};

document.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled) return;
  const { action, ...data } = button.dataset;
  if (actions[action](data) !== false) render();
});

// ---------- Campi modificati ----------
// Si salvano appena esci dal campo. Un valore non valido torna com'era.
// Qui non si ridisegna la pagina, altrimenti si chiuderebbe la tastiera.
const LIMITS = {
  reps_min: { min: 1, max: 999 }, reps_max: { min: 1, max: 999 },
  duration_sec: { min: 1, max: 7200 }, weight_kg: { min: 0, max: 999.99, integer: false },
};

const fields = {
  programName(input) { rename(input, openProgram(), 'program'); },
  dayName(input) { rename(input, openDay(), 'program_day'); },
  rest(input) {
    const item = openItem(), value = readNumber(input.value, { max: 3600 });
    if (value === undefined) return reject(input, item.rest_sec, 'Scrivi i secondi, da 0 a 3600');
    item.rest_sec = value;
    db.updateRow('program_exercise', item.id, { rest_sec: value });
    refreshItem(item);
  },
  itemNotes(input) {
    const item = openItem();
    item.notes = input.value.trim() || null;
    db.updateRow('program_exercise', item.id, { notes: item.notes });
  },
  set(input) {
    const item = openItem(), { column } = input.dataset, set = item.sets[input.dataset.set];
    const empty = input.value.trim() === '', optional = column === 'reps_max' || column === 'weight_kg';
    let value = empty && optional ? null : readNumber(input.value, LIMITS[column]);
    const old = String(set[column] ?? '').replace('.', ',');
    if (value === undefined) return reject(input, old, 'Numero non valido');
    if (column === 'reps_max' && value !== null && value < set.reps_min) return reject(input, old, 'Il massimo è più basso delle ripetizioni');
    if (column === 'reps_min' && set.reps_max !== null && value > set.reps_max) return reject(input, old, 'Supera il valore in "Fino a"');
    set[column] = value;
    input.value = String(value ?? '').replace('.', ',');
    db.saveSets(item.id, item.sets);
    refreshItem(item);
  },
  group(input) { view().group = input.value; $('#exercise-list').innerHTML = exerciseList(); },
  exercise(input) {
    const exercise = exerciseById(view().exerciseId), { column } = input.dataset, value = input.value.trim();
    if (column === 'name') {
      if (!value) return reject(input, exercise.name, 'Il nome non può essere vuoto');
      if (nameTaken(value, exercise)) return reject(input, exercise.name, 'Esiste già un esercizio con questo nome');
    }
    exercise[column] = value || null;
    db.updateRow('exercise', exercise.id, { [column]: value || null });
  },
};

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

document.addEventListener('change', event => fields[event.target.dataset.field]?.(event.target));
document.addEventListener('input', event => {
  if (event.target.id !== 'search') return;
  view().search = event.target.value;
  $('#exercise-list').innerHTML = exerciseList();
});

// ---------- Moduli ----------
const forms = {
  login,
  newExercise() {
    const name = $('#new-name').value.trim();
    if (!name) return toast('Scrivi il nome dell\'esercizio');
    if (nameTaken(name)) return toast('Esiste già un esercizio con questo nome');
    const row = { id: newId(), name, muscle_group: $('#new-group').value, equipment: $('#new-equipment').value };
    state.exercises.push({ ...row, notes: null, archived_at: null });
    db.insertRow('exercise', row);
    toast(`${name} aggiunto al catalogo`);
    render();
  },
  addItem() {
    const timed = $('#new-type').value === 'time';
    const count = readNumber($('#new-count').value, { min: 1, max: 20 });
    const amount = readNumber($('#new-reps').value, timed ? LIMITS.duration_sec : LIMITS.reps_min);
    const maxText = timed ? '' : $('#new-reps-max').value.trim();
    const max = maxText ? readNumber(maxText, LIMITS.reps_max) : null;
    const weightText = $('#new-weight').value.trim();
    const weight = weightText ? readNumber(weightText, LIMITS.weight_kg) : null;
    const rest = readNumber($('#new-rest').value, { max: 3600 });
    if (count === undefined) return toast('Le serie vanno da 1 a 20');
    if (amount === undefined) return toast(timed ? 'Controlla i secondi' : 'Controlla le ripetizioni');
    if (max === undefined || (max !== null && max < amount)) return toast('Controlla il valore in "Fino a"');
    if (weight === undefined) return toast('Controlla il peso');
    if (rest === undefined) return toast('Controlla il recupero');

    const day = openDay();
    const item = {
      id: newId(), exercise_id: view().pickedId, sort_order: (day.exercises.at(-1)?.sort_order ?? 0) + 1, rest_sec: rest, notes: null,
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
document.addEventListener('submit', event => {
  event.preventDefault();
  forms[event.target.dataset.form]?.(event.target);
});

// ---------- Avvio ----------
async function load() {
  Object.assign(state, await db.loadAll());
}
async function start() {
  $('#screen').innerHTML = '<p class="pad dim">Carico…</p>';
  try {
    await load();
    render();
  } catch (error) {
    console.error(error);
    $('#screen').innerHTML = `<div class="pad"><h1>Dati non disponibili</h1><p style="margin:12px 0 18px">Non riesco a leggere i tuoi dati. Controlla la connessione e riprova.</p><button class="main" data-action="retry">Riprova</button></div>`;
  }
}

// Se un salvataggio fallisce, ricarica dal database: lo schermo mostra sempre ciò che è salvato davvero.
db.onSaveError(async error => {
  console.error(error);
  await start();
  toast('Modifica non salvata. Controlla la connessione e riprova.');
});

db.auth.onAuthStateChange((event, session) => {
  const signedIn = !!session;
  if (signedIn === state.signedIn && event !== 'INITIAL_SESSION') return; // es. rinnovo automatico del token
  state.signedIn = signedIn;
  if (signedIn) {
    // fuori dal callback: supabase-js qui dentro non accetta altre richieste
    setTimeout(start);
  } else {
    Object.assign(state, { exercises: [], programs: [], nextDayId: null });
    resetView();
    render();
  }
});
