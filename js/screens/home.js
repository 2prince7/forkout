import { state, activeProgram, exerciseById, dayLetter, dayTitle } from '../state.js';
import { exerciseIcon, groupTag } from '../exercise-icon.js';
import { icon } from '../sidebar.js';
import { dietHome } from './diet.js';
import { esc, describeSets, describeWeight, daysAgo, plural } from '../ui.js';

const GEAR = `<button class="gear" data-action="go" data-id="settings" aria-label="Impostazioni">${icon('settings')}</button>`;

// The letters of the days: a tap shows that day
const daySwitch = (days, day) => `<div class="day-switch">${days.map(d => `<button data-action="chooseDay" data-id="${d.id}" aria-pressed="${d === day}" aria-label="Giorno ${esc(dayTitle(d))}">${dayLetter(d.id)}</button>`).join('')}</div>`;

// Two sides, gym and diet. The app opens on the last one used.
const SECTIONS = [['gym', 'Palestra'], ['diet', 'Dieta']];
export const homeScreen = () => `<div class="home"><div class="segments sections">${SECTIONS.map(([id, label]) =>
  `<button data-action="chooseSection" data-id="${id}" aria-pressed="${id === state.section}">${label}</button>`).join('')}</div>${state.section === 'diet' ? dietHome(GEAR) : gymHome()}</div>`;

function gymHome() {
  const program = activeProgram(), { workout, waiting, lastWorkout } = state;
  const notice = waiting ? `<div class="notice"><p>${plural(waiting, 'allenamento salvato', 'allenamenti salvati')} su questo dispositivo, da inviare quando torna la connessione.</p><button class="link" data-action="sendWaiting">Riprova ora</button></div>` : '';
  if (workout) return `
    <div class="hero">${GEAR}<p>Allenamento in corso</p><h1>${esc(dayTitle({ id: workout.dayId, name: workout.dayName }))}</h1><button class="main" data-action="resume">Riprendi</button></div>
    <div class="pad">${notice}<ul class="rows">${workout.exercises.map(e => `<li>${exerciseIcon(e)}<span><b>${esc(e.name)}</b></span><span class="num">${e.sets.filter(s => s.done).length} di ${e.sets.length}</span></li>`).join('')}</ul></div>`;
  if (!program?.days.length) return `
    <div class="hero">${GEAR}<h1>${program ? 'Aggiungi un giorno' : 'Crea la tua scheda'}</h1></div>
    <div class="pad">${notice}<p>${program ? `La scheda ${esc(program.name)} non ha ancora giorni.` : 'Qui troverai ogni volta il giorno da allenare. Prima serve una scheda, con i suoi giorni e i suoi esercizi.'}</p>
      <button class="main" style="margin-top:18px" data-action="${program ? 'go' : 'newProgram'}" data-id="programs">${program ? 'Apri la scheda' : 'Crea scheda'}</button></div>`;

  const next = program.days.find(d => d.id === state.nextDayId) ?? program.days[0];
  const day = program.days.find(d => d.id === state.view.todayId) ?? next;
  // No letter in the title: the selected circle below already shows it
  return `
    <div class="hero">${GEAR}
      <p>${day === next ? 'Oggi tocca a:' : 'Hai scelto:'}</p><h1>${esc(day.name)}</h1>
      <p class="small">${plural(day.exercises.length, 'esercizio', 'esercizi')}, ${plural(day.exercises.reduce((n, e) => n + e.sets.length, 0), 'serie', 'serie')}</p>
      ${program.days.length > 1 ? daySwitch(program.days, day) : ''}
      <button class="main" data-action="startWorkout" data-id="${day.id}" ${day.exercises.length ? '' : 'disabled'}>Inizia allenamento</button>
      ${lastWorkout ? `<p class="last-workout">Ultimo allenamento: <b>${esc(dayTitle({ id: lastWorkout.dayId, name: lastWorkout.name }))}</b>, ${daysAgo(lastWorkout.startedAt)}</p>` : ''}
    </div>
    <div class="pad">${notice}
      <ul class="rows">${day.exercises.map(item => {
        const exercise = exerciseById(item.exercise_id);
        return `<li>${exerciseIcon(exercise)}<span><b>${esc(exercise?.name)}</b>${groupTag(exercise)}<span class="dim small">${describeSets(item.sets)}</span>${exercise?.notes ? `<span class="dim small note">${esc(exercise.notes)}</span>` : ''}</span>
          <span class="num">${describeWeight(item.sets)}</span></li>`;
      }).join('') || '<li>Nessun esercizio in questo giorno.</li>'}</ul>
    </div>`;
}
