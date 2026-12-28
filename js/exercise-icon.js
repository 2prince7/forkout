// Round icon of an exercise: the color is the muscle group, the shape is the equipment.
import { esc } from './ui.js';

const COLORS = {
  Petto: '#e5534b', Dorso: '#4a90e2', Spalle: '#f0952d', Bicipiti: '#9468d8', Tricipiti: '#dc5c95',
  Quadricipiti: '#4fae60', Femorali: '#2aa598', Glutei: '#b27a52', Polpacci: '#d3ab14', Addome: '#7389a5',
  Cardio: '#1fb3cf',
};
const SHAPES = {
  'Bilanciere': '<path d="M1.5 12h21M6 6v12M9 8v8M15 8v8M18 6v12"/>',
  'Barra angolata': '<path d="M1.5 12H8l2 2.5 2-4 2 4 2-2.5h6.5M5 6.5v11M19 6.5v11"/>',
  'Manubri': '<path d="M8 12h8M8 6v12M16 6v12M4 8.5v7M20 8.5v7"/>',
  'Cavi': '<path d="M3 21V3h18v18M6.5 15.8l3.6-1.800M17.5 15.800l-3.6-1.8"/><path d="M3.5 3.500l4.8 11.300M20.5 3.500l-4.8 11.3" stroke-width="1.5"/>',
  'Macchina': '<path d="M7 4h10v16H7zM7 8h10M7 12h10M7 16h10M17 12h4"/>',
  'Corpo libero': '<circle cx="12" cy="4.5" r="2"/><path d="M5 9.5l7 1 7-1M12 10.5V15l-3.5 6M12 15l3.5 6"/>',
  'Macchina cardio': '<path d="M12 20.500C6.500 16.500 3 13 3 8.800A4.800 4.800 0 0 1 12 6.500 4.800 4.800 0 0 1 21 8.800C21 13 17.500 16.500 12 20.500z"/><path d="M6.500 12H9.500l1.500-3 2 5.500 1.500-2.500h3" stroke-width="1.7"/>',
};
const color = exercise => COLORS[exercise?.muscle_group] ?? '#8d8886';

export const exerciseIcon = exercise => `<span class="icon" style="--group:${color(exercise)}" aria-hidden="true"><svg viewBox="0 0 24 24">${SHAPES[exercise?.equipment] ?? '<path d="M6 12h12"/>'}</svg></span>`;
export const groupTag = exercise => exercise?.muscle_group ? `<span class="tag" style="--group:${color(exercise)}">${esc(exercise.muscle_group)}</span>` : '';
