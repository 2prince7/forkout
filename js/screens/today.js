import { state, activeProgram, exerciseById } from '../state.js';
import { exerciseIcon, groupTag } from '../exercise-icon.js';
import { esc, describeSets, describeWeight, daysAgo, plural } from '../ui.js';

export function todayScreen() {
  const program = activeProgram(), { workout, waiting, lastWorkout } = state;
  const notice = waiting ? `<div class="notice"><p>${plural(waiting, 'allenamento salvato', 'allenamenti salvati')} sul telefono, da inviare quando torna la connessione.</p><button class="link" data-action="sendWaiting">Riprova ora</button></div>` : '';
  if (workout) return `
    <div class="hero"><p>Allenamento in corso</p><h1>${esc(workout.dayName)}</h1><button class="main" data-action="resume">Riprendi</button></div>
    <div class="pad">${notice}<ul class="rows">${workout.exercises.map(e => `<li>${exerciseIcon(e)}<span><b>${esc(e.name)}</b></span><span class="num">${e.sets.filter(s => s.done).length} di ${e.sets.length}</span></li>`).join('')}</ul></div>`;
  const footer = '<p class="apart"><button class="link" data-action="logout">Esci dall\'account</button></p>';
  if (!program?.days.length) return `
    <div class="hero"><h1>${program ? 'Aggiungi un giorno' : 'Crea la tua scheda'}</h1></div>
    <div class="pad">${notice}<p>${program ? `La scheda ${esc(program.name)} non ha ancora giorni.` : 'Qui troverai ogni volta il giorno da allenare. Prima serve una scheda, con i suoi giorni e i suoi esercizi.'}</p>
      <button class="main" style="margin-top:18px" data-action="${program ? 'go' : 'newProgram'}" data-id="programs">${program ? 'Apri la scheda' : 'Crea scheda'}</button>${footer}</div>`;

  const day = program.days.find(d => d.id === state.view.todayId)
    ?? program.days.find(d => d.id === state.nextDayId) ?? program.days[0];
  const rests = [...new Set(day.exercises.map(item => item.rest_sec))]; // written once when it is the same for all
  return `
    <div class="hero">
      <p>Oggi tocca a</p><h1>${esc(day.name)}</h1>
      <p class="small">${plural(day.exercises.length, 'esercizio', 'esercizi')}, ${plural(day.exercises.reduce((n, e) => n + e.sets.length, 0), 'serie', 'serie')}${rests.length === 1 ? `, recupero ${rests[0]} s` : ''}</p>
      <button class="main" data-action="startWorkout" data-id="${day.id}" ${day.exercises.length ? '' : 'disabled'}>Inizia allenamento</button>
      ${lastWorkout ? `<p class="last-workout">Ultimo allenamento: <b>${esc(lastWorkout.name ?? 'Allenamento')}</b>, ${daysAgo(lastWorkout.startedAt)}</p>` : ''}
    </div>
    ${program.days.length > 1 ? `<div class="day-cards" role="group" aria-label="Cambia giorno">${program.days.map(d => {
      const [letter, ...rest] = d.name.split(/\s[–-]\s/);
      return `<button data-action="chooseToday" data-id="${d.id}" aria-pressed="${d === day}"><span class="num">${esc(letter)}</span>${rest.length ? `<span class="small">${esc(rest.join(' – '))}</span>` : ''}</button>`;
    }).join('')}</div>` : ''}
    <div class="pad" style="padding-top:${program.days.length > 1 ? 4 : 20}px">${notice}
      <ul class="rows">${day.exercises.map(item => {
        const exercise = exerciseById(item.exercise_id);
        return `<li>${exerciseIcon(exercise)}<span><b>${esc(exercise?.name)}</b>${groupTag(exercise)}<span class="dim small">${describeSets(item.sets)}${rests.length > 1 ? `, recupero ${item.rest_sec} s` : ''}</span>${item.notes ? `<span class="dim small note">${esc(item.notes)}</span>` : ''}</span>
          <span class="num">${describeWeight(item.sets)}</span></li>`;
      }).join('') || '<li>Nessun esercizio in questo giorno.</li>'}</ul>
      <p class="dim small" style="margin-top:16px">Scheda ${esc(program.name)}.</p>
      ${footer}
    </div>`;
}
