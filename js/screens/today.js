import { state, activeProgram, exerciseById } from '../state.js';
import { esc, describeSets, describeWeight, plural } from '../ui.js';

// Rest-end notification: a clear offer when off, a quiet line when on.
const alertsNote = () => ({
  off: '<div class="notice" style="margin-top:22px"><p>Posso avvisarti quando finisce il recupero, anche a telefono bloccato.</p><button class="link" data-action="turnOnAlerts">Attiva le notifiche</button></div>',
  on: '<p class="dim small" style="margin-top:16px">Notifica di fine recupero attiva. <button class="link" data-action="testAlert">Prova</button> <button class="link" data-action="turnOffAlerts">Disattiva</button></p>',
  blocked: '<p class="dim small" style="margin-top:16px">Le notifiche sono bloccate. Per riceverle: Impostazioni dell\'iPhone, Notifiche, Forkout.</p>',
})[state.alerts] ?? '';

export function todayScreen() {
  const program = activeProgram(), { workout, waiting } = state;
  const notice = waiting ? `<div class="notice"><p>${plural(waiting, 'allenamento salvato', 'allenamenti salvati')} sul telefono, da inviare quando torna la connessione.</p><button class="link" data-action="sendWaiting">Riprova ora</button></div>` : '';
  if (workout) return `
    <div class="hero"><p>Allenamento in corso</p><h1>${esc(workout.dayName)}</h1><button class="main" data-action="resume">Riprendi</button></div>
    <div class="pad">${notice}<ul class="rows">${workout.exercises.map(e => `<li><span><b>${esc(e.name)}</b></span><span class="num">${e.sets.filter(s => s.done).length} di ${e.sets.length}</span></li>`).join('')}</ul></div>`;
  const footer = alertsNote() + '<p class="apart"><button class="link" data-action="logout">Esci dall\'account</button></p>';
  if (!program?.days.length) return `
    <div class="hero"><h1>${program ? 'Aggiungi un giorno' : 'Crea la tua scheda'}</h1></div>
    <div class="pad">${notice}<p>${program ? `La scheda ${esc(program.name)} non ha ancora giorni.` : 'Qui troverai ogni volta il giorno da allenare. Prima serve una scheda, con i suoi giorni e i suoi esercizi.'}</p>
      <button class="main" style="margin-top:18px" data-action="${program ? 'go' : 'newProgram'}" data-id="programs">${program ? 'Apri la scheda' : 'Crea scheda'}</button>${footer}</div>`;

  const day = program.days.find(d => d.id === state.view.todayId)
    ?? program.days.find(d => d.id === state.nextDayId) ?? program.days[0];
  return `
    <div class="hero"><p>Oggi tocca a</p><h1>${esc(day.name)}</h1>
      ${program.days.length > 1 ? `<div class="chips" role="group" aria-label="Cambia giorno">${program.days.map(d =>
        `<button data-action="chooseToday" data-id="${d.id}" aria-pressed="${d === day}">${esc(d.name.split(/\s[–-]\s/)[0])}</button>`).join('')}</div>` : ''}
      <button class="main" data-action="startWorkout" data-id="${day.id}" ${day.exercises.length ? '' : 'disabled'}>Inizia allenamento</button>
    </div>
    <div class="pad">${notice}
      <ul class="rows">${day.exercises.map(item => `
        <li><span><b>${esc(exerciseById(item.exercise_id)?.name)}</b><span class="dim small">${describeSets(item.sets)}, recupero ${item.rest_sec} s${item.notes ? `<br>${esc(item.notes)}` : ''}</span></span>
        <span class="num">${describeWeight(item.sets)}</span></li>`).join('') || '<li>Nessun esercizio in questo giorno.</li>'}</ul>
      <p class="dim small" style="margin-top:16px">Scheda ${esc(program.name)}.</p>
      ${footer}
    </div>`;
}
