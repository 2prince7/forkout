// Settings: name, programs, history, colors, logout. Everything that is not needed at every workout.
import { state, activeProgram } from '../state.js';
import { icon } from '../sidebar.js';
import { esc, backTo } from '../ui.js';

const THEMES = [['auto', 'Automatico'], ['light', 'Chiaro'], ['dark', 'Scuro']];
const PERSON = '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6"/></svg>';
export const nameBadge = name => name ? esc([...name][0].toUpperCase()) : PERSON;

const tile = (id, title, text) => `<button class="tile" data-action="go" data-id="${id}">
  <span class="icon accent" aria-hidden="true">${icon(id)}</span><b>${title}</b><span class="dim small">${text}</span></button>`;

export const settingsScreen = () => `<div class="pad">${backTo('home', 'Home')}<h1>Impostazioni</h1>
  <label class="profile"><span class="icon letter" id="name-badge" aria-hidden="true">${nameBadge(state.userName)}</span>
    <input id="user-name" data-field="userName" aria-label="Il tuo nome" placeholder="Scrivi il tuo nome" autocomplete="given-name" enterkeyhint="done" maxlength="40" value="${esc(state.userName)}"></label>
  <div class="tiles">
    ${tile('programs', 'Schede', activeProgram() ? `Attiva: <b>${esc(activeProgram().name)}</b>` : 'Nessuna scheda attiva')}
    ${tile('exercises', 'Esercizi', 'Il catalogo da cui componi le schede')}
    ${tile('history', 'Storico', 'Allenamenti fatti e pesi nel tempo')}
  </div>
  <h2 class="section">Tema</h2>
  <div class="segments" style="margin-top:0">${THEMES.map(([id, label]) =>
    `<button data-action="chooseTheme" data-id="${id}" aria-pressed="${window.theme.choice === id}">${label}</button>`).join('')}</div>
  <p class="apart account"><span class="dim small">${esc(state.userEmail)}</span><button class="link" data-action="logout">Esci dall'account</button></p></div>`;
