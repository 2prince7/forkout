// Programs: list of days, day editor, adding an exercise.
import { state, openProgram, openDay, exerciseById, dayLetter, dayTitle } from '../state.js';
import { esc, formatKg, formatDuration, toMinutes, describeSets, describeWeight, plural, backBar, backTo, videoLink, NAME } from '../ui.js';
import { choiceList } from '../dropdown.js';
import { exerciseIcon } from '../exercise-icon.js';
import { exercisePicker } from './exercises.js';

export function programsScreen() {
  const { view } = state;
  if (openDay()) return view.picking ? addExerciseScreen() : dayScreen();
  return `<div class="pad">${backTo('settings', 'Impostazioni')}<h1>Schede</h1>
    ${programList()}</div>`;
}

function programList() {
  const program = openProgram();
  if (!program) return `<p style="margin-bottom:16px">Una scheda raccoglie i giorni di allenamento, per esempio A, B e C, che si alternano.</p>
    <button class="main" data-action="newProgram">Crea la prima scheda</button>`;
  return `
    <div class="chips">${state.programs.map(p =>
      `<button data-action="openProgram" data-id="${p.id}" aria-pressed="${p === program}">${esc(p.name)}</button>`).join('')}
      <button data-action="newProgram">+ Nuova</button></div>
    <label class="field" style="margin-top:18px">${NAME} della scheda<input id="program-label" data-field="programName" autocomplete="off" maxlength="60" value="${esc(program.name)}"></label>
    <label class="field">Note<textarea id="program-notes" data-field="programNotes" rows="2" maxlength="1000" placeholder="es. ottobre-novembre">${esc(program.notes)}</textarea></label>
    <div style="margin:10px 0 18px">${program.is_active
      ? '<p class="dim">È la scheda attiva: i giorni si alternano in questo ordine.</p>'
      : `<button class="ghost" data-action="activate" ${program.days.length ? '' : 'disabled'}>Rendi attiva</button>`}</div>
    <div class="days">${program.days.map(day => `<div class="card"><button data-action="openDay" data-id="${day.id}">
      <span class="icon letter" aria-hidden="true">${dayLetter(day.id)}</span><span><span class="num day-name">${esc(day.name)}</span><br><span class="dim small">${plural(day.exercises.length, 'esercizio', 'esercizi')}, ${day.exercises.reduce((n, e) => n + e.sets.length, 0)} serie</span></span>
      <span aria-hidden="true">›</span></button></div>`).join('')}</div>
    <button class="ghost wide" data-action="addDay">+ Aggiungi giorno</button>
    ${program.is_active ? '' : '<p class="apart"><button class="link" data-action="deleteProgram">Elimina questa scheda</button></p>'}`;
}

function dayScreen() {
  const day = openDay(), program = openProgram(), index = program.days.indexOf(day);
  return `<div class="pad narrow">
    ${backBar('data-action="closeDay"', esc(program.name))}
    <div class="day-name-row"><span class="icon letter" aria-hidden="true">${dayLetter(day.id)}</span><label class="field">${NAME} del giorno<input id="day-label" data-field="dayName" autocomplete="off" maxlength="60" value="${esc(day.name)}"></label></div>
    ${day.exercises.map((item, i) => itemCard(item, i, day.exercises.length)).join('') || '<p class="dim" style="margin-bottom:14px">Ancora nessun esercizio.</p>'}
    <button class="main" data-action="startPicking">+ Aggiungi esercizio</button>
    ${program.days.length > 1 ? `<div class="actions" style="justify-content:center">
      <button class="ghost" data-action="moveDay" data-step="-1" ${index ? '' : 'disabled'}>Giorno prima</button>
      <button class="ghost" data-action="moveDay" data-step="1" ${index < program.days.length - 1 ? '' : 'disabled'}>Giorno dopo</button></div>
      <p class="dim small" style="text-align:center;margin-top:6px">Posizione nella rotazione: ${index + 1} di ${program.days.length}</p>` : ''}
    <p class="apart"><button class="link" data-action="deleteDay">Elimina questo giorno</button></p></div>`;
}

export const itemSummary = item => `${describeSets(item.sets)}, recupero ${formatDuration(item.rest_sec)}`;

function itemCard(item, index, count) {
  const open = state.view.itemId === item.id;
  return `<div class="card">
    <button data-action="openItem" data-id="${item.id}" aria-expanded="${open}">
      ${exerciseIcon(exerciseById(item.exercise_id))}<span><b>${esc(exerciseById(item.exercise_id)?.name)}</b><br><span class="dim small" id="summary-${item.id}">${itemSummary(item)}</span></span>
      <span class="num" id="weight-${item.id}">${describeWeight(item.sets)}</span></button>
    ${open ? itemEditor(item, index, count) : ''}</div>`;
}

function itemEditor(item, index, count) {
  const { notes, video_url } = exerciseById(item.exercise_id) ?? {};
  const timed = item.sets.some(s => s.duration_sec), minutes = item.sets.some(s => s.duration_sec > 60), unit = minutes ? 'Minuti' : 'Secondi';
  const input = (i, field, value, label, mode) =>
    `<input id="${field}-${i}" data-field="set" data-set="${i}" data-column="${field}" ${minutes && field === 'duration_sec' ? 'data-minutes' : ''} inputmode="${mode}" autocomplete="off" aria-label="${label}, serie ${i + 1}" placeholder="–" value="${value ?? ''}">`;
  return `<div class="editor">
    ${notes || video_url ? `<div class="technique"><p class="small">${esc(notes)}</p>${videoLink(video_url)}</div>` : ''}
    <div class="set-row ${timed ? 'timed' : ''} dim small" aria-hidden="true"><span></span>${timed ? `<span>${unit}</span>` : '<span>Rip.</span><span>Fino a</span>'}<span>Peso, kg</span><span></span></div>
    ${item.sets.map((s, i) => `<div class="set-row ${timed ? 'timed' : ''}"><span class="num">${i + 1}</span>
      ${timed ? input(i, 'duration_sec', minutes ? toMinutes(s.duration_sec) : s.duration_sec, unit, minutes ? 'decimal' : 'numeric')
        : input(i, 'reps_min', s.reps_min, 'Ripetizioni', 'numeric') + input(i, 'reps_max', s.reps_max, 'Ripetizioni massime', 'numeric')}
      ${input(i, 'weight_kg', formatKg(s.weight_kg), 'Peso', 'decimal')}
      <button data-action="removeSet" data-set="${i}" aria-label="Togli serie ${i + 1}" ${item.sets.length < 2 ? 'disabled' : ''}>✕</button></div>`).join('')}
    <div class="actions"><button class="ghost" data-action="addSet">+ Serie</button>
      <button class="ghost" data-action="moveItem" data-step="-1" ${index ? '' : 'disabled'}>Sposta su</button>
      <button class="ghost" data-action="moveItem" data-step="1" ${index < count - 1 ? '' : 'disabled'}>Sposta giù</button></div>
    <label class="field">Recupero, secondi<input id="item-rest" data-field="rest" inputmode="numeric" autocomplete="off" value="${item.rest_sec}"></label>
    <p style="margin-top:14px;text-align:right"><button class="link" data-action="deleteItem">Togli dal giorno</button></p></div>`;
}

function addExerciseScreen() {
  const exercise = exerciseById(state.view.pickedId), cardio = exercise?.muscle_group === 'Cardio';
  return `<div class="pad">${backBar('data-action="stopPicking"', exercise ? 'Scegli un altro' : esc(dayTitle(openDay())))}
    <h1>${exercise ? esc(exercise.name) : 'Aggiungi esercizio'}</h1>
    ${exercise?.notes ? `<p class="dim" style="margin-top:6px">${esc(exercise.notes)}</p>` : ''}
    ${exercise ? `<form class="card padded" style="margin-top:16px" data-form="addItem">
      <div class="grid2">
        <label class="field">Serie<input id="new-count" autocomplete="off" inputmode="numeric" value="${cardio ? 1 : 4}"></label>
        ${choiceList('Tipo', [['reps', 'Ripetizioni'], ['time', 'Secondi'], ['minutes', 'Minuti']], cardio ? 'minutes' : 'reps', 'name="new-type"')}
        <label class="field">Ripetizioni o durata<input id="new-reps" autocomplete="off" inputmode="decimal" value="${cardio ? 20 : 10}"></label>
        <label class="field">Fino a, facoltativo<input id="new-reps-max" autocomplete="off" inputmode="numeric" placeholder="es. 12"></label>
        <label class="field">Peso, kg<input id="new-weight" autocomplete="off" inputmode="decimal" placeholder="${exercise.equipment === 'Corpo libero' ? 'Corpo libero' : 'es. 40'}"></label>
        <label class="field">Recupero, secondi<input id="new-rest" autocomplete="off" inputmode="numeric" value="90"></label>
      </div>
      <p class="dim small" style="margin:12px 0 18px">Crea serie tutte uguali. Dopo puoi modificarle una per una.</p>
      <button class="main">Aggiungi al giorno</button></form>` : exercisePicker()}</div>`;
}
