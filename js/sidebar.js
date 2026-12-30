// Icons of the sections, and the menu on the left that only wide windows show (see "Wide windows" in style.css).
import { state } from './state.js';
import { $ } from './ui.js';

export const ICONS = {
  home: '<path d="M4 11l8-7 8 7v9.5h-5.5V14h-5v6.5H4z"/>',
  programs: '<path d="M5 3h14v18H5zM9 8h6M9 12h6M9 16h4"/>',
  exercises: '<path d="M2 12h20M6 6v12M18 6v12M3 9v6M21 9v6"/>',
  history: '<path d="M3 20h18M5 15l5-5 4 3 6-8"/>',
  plans: '<path d="M4 5h16v16H4zM4 10h16M8 2.500V7M16 2.500V7"/>',
  foods: '<path d="M12 7.500c-2-1.500-7-1-7 5C5 17 8 21 10 21c1 0 1.300-.5 2-.5s1 .5 2 .5c2 0 5-4 5-8.500 0-6-5-6.500-7-5zM12 7.500C12 5 13 3.500 15 3"/>',
  settings: '<path d="M9.9 5.3L10.1 2.4L13.9 2.4L14.1 5.3L15.3 5.8L17.5 3.9L20.1 6.5L18.2 8.7L18.7 9.9L21.6 10.1L21.6 13.9L18.7 14.1L18.2 15.3L20.1 17.5L17.5 20.1L15.3 18.2L14.1 18.7L13.9 21.6L10.1 21.6L9.9 18.7L8.7 18.2L6.5 20.1L3.9 17.5L5.8 15.3L5.3 14.1L2.4 13.9L2.4 10.1L5.3 9.9L5.8 8.7L3.9 6.5L6.5 3.9L8.7 5.8z"/><circle cx="12" cy="12" r="3"/>',
};
export const icon = id => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[id]}</svg>`;

const ENTRIES = [['home', 'Home'], ['programs', 'Schede'], ['exercises', 'Esercizi'], ['history', 'Storico'], ['plans', 'Piani dieta'], ['foods', 'Alimenti'], ['settings', 'Impostazioni']];

// Drawn once, then only updated, so the keyboard focus stays where it is.
export function updateSidebar() {
  const sidebar = $('#sidebar'), { screen } = state.view, inWorkout = screen === 'workout' || screen === 'finish';
  sidebar.hidden = !state.signedIn;
  if (!sidebar.innerHTML) sidebar.innerHTML = `
    <p class="brand"><img src="icons/icon-192.png?v=2" alt="">Forkout</p>
    ${ENTRIES.map(([id, label]) => `<button data-action="go" data-id="${id}">${icon(id)}${label}</button>`).join('')}
    <button class="resume" data-action="resume">Riprendi allenamento</button>`;
  for (const button of sidebar.querySelectorAll('[data-id]')) {
    if (button.dataset.id === (inWorkout ? 'home' : screen)) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  // the gym side of the Home already has its own button
  sidebar.querySelector('.resume').hidden = !state.workout || inWorkout || (screen === 'home' && state.section === 'gym');
}
