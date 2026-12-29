// App state: the loaded data and what is on screen.

export const MUSCLE_GROUPS = ['Petto', 'Dorso', 'Spalle', 'Bicipiti', 'Tricipiti', 'Quadricipiti', 'Femorali', 'Glutei', 'Polpacci', 'Addome', 'Cardio'];
export const EQUIPMENT = ['Bilanciere', 'Barra angolata', 'Manubri', 'Cavi', 'Macchina', 'Corpo libero', 'Macchina cardio'];

const emptyView = () => ({
  screen: 'home',        // home | settings | programs | exercises | history | workout | finish
  todayId: null,         // day chosen on the Home screen
  programId: null,       // open program
  dayId: null,           // open day
  itemId: null,          // open exercise of the day
  picking: false,        // choosing an exercise to add
  pickedId: null,        // chosen exercise, to be configured
  exerciseId: null,      // open catalog exercise
  search: '', group: '', // catalog filters
  chartId: null,         // exercise of the weight chart
  infoOpen: false,       // explanation of the weight changes, at the end of a workout
  sessionId: null,       // open past workout
  allSessions: false,    // show the whole list of past workouts
});

export const state = { signedIn: false, exercises: [], programs: [], nextDayId: null, lastWorkout: null, userId: null, userName: '', userEmail: '', workout: null, waiting: 0, history: null, historyFailed: false, view: emptyView() };
export const resetView = () => { state.view = emptyView(); };

export const activeProgram = () => state.programs.find(p => p.is_active);
export const openProgram = () => state.programs.find(p => p.id === state.view.programId) ?? activeProgram() ?? state.programs[0];
export const openDay = () => openProgram()?.days.find(d => d.id === state.view.dayId);
export const openItem = () => openDay()?.exercises.find(e => e.id === state.view.itemId);
// The letter of a day is not saved: it follows the position in the program, so the first is always A.
export const dayLetter = id => {
  const position = state.programs.map(p => p.days.findIndex(d => d.id === id)).find(i => i >= 0);
  return position === undefined ? '' : String.fromCharCode(65 + position % 26);
};
// "A – Petto e dorso". A day that is no longer in a program has no letter.
export const dayTitle = ({ id, name }) => [dayLetter(id), name ?? 'Allenamento'].filter(Boolean).join(' – ');
export const exerciseById = id => state.exercises.find(e => e.id === id);
