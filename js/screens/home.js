import { state, activeProgram, exerciseById, dayLetter, dayTitle } from '../state.js';
import { exerciseIcon, groupTag } from '../exercise-icon.js';
import { icon } from '../sidebar.js';
import { esc, describeSets, describeWeight, daysAgo, plural } from '../ui.js';

const GEAR = `<button class="gear" data-action="go" data-id="settings" aria-label="Impostazioni">${icon('settings')}</button>`;

// Arrows around the letters of the days. After the last day it starts again from the first.
const arrow = (step, label, path) => `<button data-action="stepDay" data-step="${step}" aria-label="${label}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg></button>`;
const daySwitch = (days, day) => `<div class="day-switch">${arrow(-1, 'Giorno precedente', 'M15 5l-7 7 7 7')}
        <p aria-label="Giorno ${days.indexOf(day) + 1} di ${days.length}">${days.map(d => `<span ${d === day ? 'class="chosen"' : ''}>${dayLetter(d.id)}</span>`).join('')}</p>
        ${arrow(1, 'Giorno successivo', 'M9 5l7 7-7 7')}</div>`;

export function homeScreen() {
  const program = activeProgram(), { workout, waiting, lastWorkout } = state;
  const notice = waiting ? `<div class="notice"><p>${plural(waiting, 'allenamento salvato', 'allenamenti salvati')} su questo dispositivo, da inviare quando torna la connessione.</p><button class="link" data-action="sendWaiting">Riprova ora</button></div>` : '';
  if (workout) return `
    <div class="home"><div class="hero">${GEAR}<p>Allenamento in corso</p><h1>${esc(dayTitle({ id: workout.dayId, name: workout.dayName }))}</h1><button class="main" data-action="resume">Riprendi</button></div>
    <div class="pad">${notice}<ul class="rows">${workout.exercises.map(e => `<li>${exerciseIcon(e)}<span><b>${esc(e.name)}</b></span><span class="num">${e.sets.filter(s => s.done).length} di ${e.sets.length}</span></li>`).join('')}</ul></div></div>`;
  if (!program?.days.length) return `
    <div class="home"><div class="hero">${GEAR}<h1>${program ? 'Aggiungi un giorno' : 'Crea la tua scheda'}</h1></div>
    <div class="pad">${notice}<p>${program ? `La scheda ${esc(program.name)} non ha ancora giorni.` : 'Qui troverai ogni volta il giorno da allenare. Prima serve una scheda, con i suoi giorni e i suoi esercizi.'}</p>
      <button class="main" style="margin-top:18px" data-action="${program ? 'go' : 'newProgram'}" data-id="programs">${program ? 'Apri la scheda' : 'Crea scheda'}</button></div></div>`;

  const next = program.days.find(d => d.id === state.nextDayId) ?? program.days[0];
  const day = program.days.find(d => d.id === state.view.todayId) ?? next;
  return `
    <div class="home"><div class="hero">${GEAR}
      <p>${day === next ? 'Oggi tocca a' : 'Hai scelto'}</p><h1>${esc(dayTitle(day))}</h1>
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
    </div></div>`;
}
