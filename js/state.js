// Lo stato dell'app: i dati scaricati e cosa si sta guardando.

export const MUSCLE_GROUPS = ['Petto', 'Dorso', 'Spalle', 'Bicipiti', 'Tricipiti', 'Quadricipiti', 'Femorali', 'Glutei', 'Polpacci', 'Addome'];
export const EQUIPMENT = ['Bilanciere', 'Manubri', 'Cavi', 'Macchina', 'Corpo libero'];

const emptyView = () => ({
  screen: 'today',       // today | programs
  segment: 'programs',   // programs | exercises
  todayId: null,         // giorno scelto nella schermata Oggi
  programId: null,       // scheda aperta
  dayId: null,           // giorno aperto
  itemId: null,          // esercizio del giorno aperto
  picking: false,        // sto scegliendo un esercizio da aggiungere
  pickedId: null,        // esercizio scelto, da configurare
  exerciseId: null,      // esercizio del catalogo aperto
  search: '', group: '', // filtri del catalogo
});

export const state = { signedIn: false, exercises: [], programs: [], nextDayId: null, view: emptyView() };
export const resetView = () => { state.view = emptyView(); };

export const activeProgram = () => state.programs.find(p => p.is_active);
export const openProgram = () => state.programs.find(p => p.id === state.view.programId) ?? activeProgram() ?? state.programs[0];
export const openDay = () => openProgram()?.days.find(d => d.id === state.view.dayId);
export const openItem = () => openDay()?.exercises.find(e => e.id === state.view.itemId);
export const exerciseById = id => state.exercises.find(e => e.id === id);
