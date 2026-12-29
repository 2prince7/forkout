// Workout in progress, rest panel and end-of-workout summary.
import { state, dayTitle } from '../state.js';
import { workout, currentExercise, currentSet, nextExercise, weightChanges } from '../workout.js';
import { loadDrawing } from '../load-drawing.js';
import { exerciseIcon } from '../exercise-icon.js';
import { $, esc, formatKg, formatTime, formatDuration, toMinutes, plural, videoLink } from '../ui.js';

const tick = '<span class="tick" role="img" aria-label="Fatta"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 7l4 4 6-8"/></svg></span>';
const restStrip = '<button class="rest-strip" id="rest-strip" data-action="growRest"><i id="rest-strip-level"></i><span id="rest-strip-title"></span><span class="num" id="rest-strip-clock"></span></button>';
const describe = s => `${s.weight == null ? '' : formatKg(s.weight) + ' kg × '}${s.duration ? formatDuration(s.duration) : s.reps}`;

export function workoutScreen() {
  const w = workout(), exercise = currentExercise(), finished = exercise.sets.every(s => s.done);
  // the rest sits below the set it follows, or on top while another exercise is on screen
  const restAfter = !w.rest?.small ? null : w.rest.of[0] === w.index ? w.rest.of[1] : -1;
  return `<div class="training">
    <div class="top"><button class="back" data-action="go" data-id="home">‹ Home</button><span class="num" id="elapsed"></span><button class="end" data-action="finish">Termina</button></div>
    <div class="progress" aria-hidden="true">${w.exercises.map(e => `<i ${e === exercise ? 'class="current"' : ''}><b style="width:${e.sets.filter(s => s.done).length / e.sets.length * 100}%"></b></i>`).join('')}</div>
    <div class="exercise-title">${exerciseIcon(exercise)}<div><p class="dim small">${esc(exercise.muscle_group ?? 'Esercizio')}, ${w.index + 1} di ${w.exercises.length}</p><h2>${esc(exercise.name)}</h2>
      ${exercise.notes ? `<p class="small">${esc(exercise.notes)}</p>` : ''}</div>${videoLink(exercise.video_url)}</div>
    <div id="load">${loadHtml()}</div>
    <div class="set-list">${restAfter === -1 ? restStrip : ''}${exercise.sets.map((s, i) => (i === w.setIndex ? openSet(s, i, exercise) : `
      <button class="set-line ${s.done ? 'done' : ''}" data-action="selectSet" data-set="${i}" aria-label="Serie ${i + 1}, ${describe(s)}, ${s.done ? 'fatta, tocca per correggerla' : 'da fare'}">
        <span class="num">${i + 1}</span><span class="num">${describe(s)}</span>${tick}</button>`) + (i === restAfter ? restStrip : '')).join('')}</div>
    ${finished && !nextExercise() ? '<div class="pad"><button class="main" data-action="finish">Termina allenamento</button></div>' : ''}</div>`;
}

export function loadHtml() {
  const exercise = currentExercise(), set = currentSet() ?? exercise.sets.at(-1), load = loadDrawing(exercise.equipment, set.weight);
  return load ? `<div class="load">${load.drawing}<p class="small dim">${load.caption}</p></div>` : '';
}

function openSet(set, index, exercise) {
  // bodyweight exercises hide the weight until it is asked for
  const hideWeight = set.weight == null && (exercise.equipment === 'Corpo libero' || !!set.duration);
  // the unit follows the planned duration, so it does not change while the value is adjusted
  const timed = !!set.duration, minutes = set.planned.duration > 60, step = exercise.equipment === 'Manubri' ? 1 : 2.5;
  if (workout().hold) return `<div class="open-set"><h3>Serie ${index + 1} di ${exercise.sets.length}</h3>
    <p class="num" id="hold-time"></p><button class="main" data-action="stopHold">Ferma e registra</button></div>`;
  const stepper = (field, label, value, by, mode) => `<div><label class="dim small" for="${field}">${label}</label><div class="stepper">
    <button data-action="step" data-column="${field}" data-by="${-by}" aria-label="${label}, diminuisci">−</button>
    <input id="${field}" data-field="performed" data-column="${field}" inputmode="${mode}" autocomplete="off" placeholder="–" value="${value}">
    <button data-action="step" data-column="${field}" data-by="${by}" aria-label="${label}, aumenta">+</button></div></div>`;
  const title = `Serie ${index + 1} di ${exercise.sets.length}${set.target ? `<span class="dim small">Obiettivo ${set.target}</span>` : ''}`;
  // a done set folds again with a tap on its title
  return `<div class="open-set ${set.done ? 'done' : ''}"><h3>${set.done ? `<button data-action="closeSet" aria-expanded="true">${title}${tick}</button>` : title}</h3>
    <div class="steppers">${hideWeight ? '' : stepper('weight', 'Peso, kg', formatKg(set.weight), step, 'decimal')}
      ${timed ? (minutes ? stepper('duration', 'Durata, minuti', toMinutes(set.duration), 60, 'decimal') : stepper('duration', 'Durata, secondi', set.duration, 5, 'numeric')) : stepper('reps', 'Ripetizioni', set.reps, 1, 'numeric')}</div>
    ${hideWeight ? `<button class="link" data-action="addWeight" data-by="${step}">Aggiungi peso</button>` : ''}
    ${set.done ? '<p class="apart" style="margin-top:14px"><button class="link" data-action="resetSet">Reset serie</button></p>'
      : `<button class="main" data-action="${timed ? 'startHold' : 'completeSet'}">${timed ? `Avvia ${formatDuration(set.duration)}` : 'Serie fatta'}</button>`}</div>`;
}

export const workoutFooter = () => {
  const { index, exercises } = workout();
  // from a finished exercise, go to the next one with sets to do, even if it comes before
  const skipDone = currentExercise().sets.every(s => s.done) && nextExercise();
  return `<button class="ghost" data-action="moveExercise" data-step="-1" ${index ? '' : 'disabled'}>‹ Precedente</button>
    <button class="ghost" id="next-exercise" data-action="${skipDone ? 'nextOpen' : 'moveExercise'}" data-step="1" ${skipDone || index < exercises.length - 1 ? '' : 'disabled'}>Successivo ›</button>`;
};

export function finishScreen() {
  const w = workout(), sets = w.exercises.flatMap(e => e.sets), done = sets.filter(s => s.done), missing = sets.length - done.length;
  const volume = Math.round(done.reduce((sum, s) => sum + (s.weight ?? 0) * (s.reps ?? 0), 0)), changes = weightChanges();
  return `<div class="finish">
    <div class="hero"><p>${esc(dayTitle({ id: w.dayId, name: w.dayName }))}</p><h1>${missing ? 'Finisci qui?' : 'Allenamento completo'}</h1>
      <div class="figures"><p><span class="num">${Math.max(1, Math.round((w.endedAt - w.startedAt) / 60000))}</span>minuti</p><p><span class="num">${done.length}</span>serie fatte</p><p><span class="num">${volume.toLocaleString('it-IT')}</span>kg sollevati</p></div></div>
    <div class="pad">
      ${missing ? `<p style="margin-bottom:18px">${plural(missing, 'serie non fatta', 'serie non fatte')}: non ${missing === 1 ? 'verrà registrata' : 'verranno registrate'}.</p>` : ''}
      <div class="with-info"><h2>${changes.length ? 'Aggiorna la scheda' : 'Nessun peso da aggiornare'}</h2>${changes.length ? `<button class="info" data-action="toggleInfo" aria-label="Come funziona" aria-expanded="${state.view.infoOpen}"><span aria-hidden="true">i</span></button>` : ''}
        ${changes.length > 1 ? `<label class="change-all">Seleziona tutte<input type="checkbox" id="change-all" data-field="changeAll" ${changes.every(c => c.checked) ? 'checked' : ''}></label>` : ''}</div>
      ${changes.length && state.view.infoOpen ? '<p class="dim" style="margin:0 0 10px">Gli aumenti sono già spuntati. Le modifiche spuntate le ritrovi al prossimo allenamento.</p>' : ''}
      ${changes.map((c, i) => `<label class="change"><input type="checkbox" id="change-${i}" data-field="change" data-key="${esc(c.key)}" ${c.checked ? 'checked' : ''}>
        <span><b>${esc(c.name)}</b><br><span class="dim small">Serie ${c.sets.join(', ')}</span></span>
        <span class="num">${c.unit === 's' ? `${formatDuration(c.before)} → ${formatDuration(c.after)}` : `${c.before == null ? 'Vuoto' : formatKg(c.before)} → ${formatKg(c.after)} kg`}</span></label>`).join('')}
      <button class="main" style="margin-top:22px" data-action="saveWorkout" ${done.length ? '' : 'disabled'}>Salva allenamento</button>
      <button class="wide" style="margin-top:6px" data-action="resume">Torna all'allenamento</button>
      <p class="apart"><button class="link" data-action="discardWorkout">Elimina senza salvare</button></p></div></div>`;
}

// Updates clocks without redrawing the page.
export function updateClocks(visible) {
  const w = workout(), panel = $('#rest'), rest = w?.rest, now = Date.now();
  panel.hidden = !(visible && rest && !rest.small);
  if (!w || !visible || !$('#elapsed')) return;
  $('#elapsed').textContent = formatTime((now - w.startedAt) / 1000);
  if (w.hold && $('#hold-time')) $('#hold-time').textContent = formatTime(Math.ceil((w.hold.endsAt - now) / 1000));
  // "Successivo" lights up when the exercise is finished and so is its rest
  $('#next-exercise').classList.toggle('lit', $('#next-exercise').dataset.action === 'nextOpen' && (!rest || rest.endsAt <= now));
  if (!rest) return;
  const left = (rest.endsAt - now) / 1000, over = left <= 0, clock = formatTime(Math.ceil(left));
  panel.classList.toggle('over', over);
  $('#rest-clock').textContent = clock;
  $('#rest-clock').hidden = over;
  $('#rest-title').textContent = over ? 'Recupero finito' : 'Recupero';
  $('#rest-skip').textContent = over ? 'Inizia la serie' : 'Salta recupero';
  $('#rest-adjust').hidden = over;
  const level = Math.max(0, Math.min(1, left / rest.length));
  $('#rest-level').style.transform = `scaleY(${level})`;
  if ($('#rest-strip')) {
    $('#rest-strip').classList.toggle('over', over);
    // once it is over, a tap closes it instead of opening the full screen
    $('#rest-strip').dataset.action = over ? 'closeRest' : 'growRest';
    $('#rest-strip-title').textContent = over ? 'Recupero finito' : 'Recupero';
    $('#rest-strip-clock').textContent = over ? '' : clock;
    $('#rest-strip-level').style.transform = `scaleX(${level})`;
  }
  const exercise = currentExercise(), next = exercise.sets.findIndex(s => !s.done), set = exercise.sets[next];
  if (!set) $('#rest-next').textContent = nextExercise() ? `Poi ${nextExercise().name}` : '';
  else $('#rest-next').textContent = rest.of[0] === w.index ? `Poi serie ${next + 1} di ${exercise.sets.length}: ${describe(set)}` : `Poi ${exercise.name}`;
}
