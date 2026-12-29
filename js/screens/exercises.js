// Exercise catalog: search, edit, archive, new exercise.
import { state, openDay, MUSCLE_GROUPS, EQUIPMENT } from '../state.js';
import { esc, backTo, videoLink } from '../ui.js';
import { exerciseIcon } from '../exercise-icon.js';

// A missing value shows as such, instead of looking like the first of the list
const options = (list, selected) => (selected === null ? '<option value="" selected>Nessuno</option>' : '') + list.map(name => `<option ${name === selected ? 'selected' : ''}>${name}</option>`).join('');

// The link to paste, with the button that opens it next to it
const videoField = (attributes, url) => `<div class="video-field"><label class="field">Video<input ${attributes} type="url" maxlength="500" autocomplete="off" placeholder="Incolla il link" value="${esc(url)}"></label>${videoLink(url)}</div>`;

// "extra" goes below the list, or below the filters when the window is wide
const filters = (extra = '') => `<div class="catalog"><div class="filters">
  <label class="field">Cerca<input id="search" type="search" autocomplete="off" placeholder="es. panca" value="${esc(state.view.search)}"></label>
  <label class="field">Gruppo<select id="group" data-field="group"><option value="">Tutti</option>${options(MUSCLE_GROUPS, state.view.group)}</select></label></div>
  <ul class="rows" id="exercise-list" style="margin:10px 0 24px">${exerciseList()}</ul>${extra}</div>`;

export const exercisePicker = () => filters();

export const exercisesScreen = () => `<div class="pad">${backTo('settings', 'Impostazioni')}<h1>Esercizi</h1>
  ${filters(`<div class="new-exercise"><h2 class="section">Nuovo esercizio</h2>
  <form class="card padded" data-form="newExercise" novalidate>
    <label class="field" style="margin-top:0">Nome<input id="new-name" maxlength="80" autocomplete="off"></label>
    <div class="grid2">
      <label class="field">Gruppo<select id="new-group">${options(MUSCLE_GROUPS)}</select></label>
      <label class="field">Attrezzo<select id="new-equipment">${options(EQUIPMENT)}</select></label>
    </div>
    <label class="field">Note tecniche<input id="new-notes" maxlength="300" autocomplete="off" placeholder="es. panca a 45°"></label>
    ${videoField('id="new-video"')}
    <button class="main" style="margin-top:16px">Aggiungi al catalogo</button>
  </form></div>`)}</div>`;

export function exerciseList() {
  const { search, group, picking } = state.view, text = search.trim().toLowerCase();
  const found = state.exercises
    .filter(e => (!picking || !e.archived_at) && (!group || e.muscle_group === group) && e.name.toLowerCase().includes(text))
    .sort((a, b) => !!a.archived_at - !!b.archived_at
      || MUSCLE_GROUPS.indexOf(a.muscle_group) - MUSCLE_GROUPS.indexOf(b.muscle_group)
      || a.name.localeCompare(b.name, 'it'));
  return found.map(e => {
    const details = [e.muscle_group, e.equipment, e.archived_at && 'Archiviato'].filter(Boolean).map(esc).join(' · ');
    const label = `${exerciseIcon(e)}<span class="${e.archived_at ? 'dim' : ''}"><b>${esc(e.name)}</b><span class="dim small">${details}</span>${e.notes ? `<span class="dim small note">${esc(e.notes)}</span>` : ''}</span>`;
    if (picking && openDay().exercises.some(item => item.exercise_id === e.id)) return `<li>${label}<span class="dim small">Già nel giorno</span></li>`;
    if (picking) return `<li>${label}<button class="ghost" data-action="pick" data-id="${e.id}">Scegli</button></li>`;
    const open = state.view.exerciseId === e.id;
    return `<li class="fold"><button data-action="openExercise" data-id="${e.id}" aria-expanded="${open}">${label}<span class="fold-arrow" aria-hidden="true">›</span></button>${open ? editor(e) : ''}</li>`;
  }).join('') || '<li>Nessun esercizio trovato.</li>';
}

const editor = e => `<div>
  <label class="field" style="margin-top:0">Nome<input id="edit-name" data-field="exercise" data-column="name" maxlength="80" value="${esc(e.name)}"></label>
  <div class="grid2">
    <label class="field">Gruppo<select id="edit-group" data-field="exercise" data-column="muscle_group">${options(MUSCLE_GROUPS, e.muscle_group)}</select></label>
    <label class="field">Attrezzo<select id="edit-equipment" data-field="exercise" data-column="equipment">${options(EQUIPMENT, e.equipment)}</select></label>
  </div>
  <label class="field">Note tecniche<input id="edit-notes" data-field="exercise" data-column="notes" maxlength="300" value="${esc(e.notes)}"></label>
  ${videoField('id="edit-video" data-field="exercise" data-column="video_url"', e.video_url)}
  <div class="actions" style="flex-wrap:nowrap;justify-content:space-between">
    <p class="dim small">${e.archived_at ? 'Non compare quando componi una scheda.' : 'Se lo archivi resta nelle schede e nello storico, ma non lo trovi più tra quelli da aggiungere.'}</p>
    <button class="link" data-action="toggleArchive" data-id="${e.id}">${e.archived_at ? 'Riattiva' : 'Archivia'}</button>
  </div></div>`;
