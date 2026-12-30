// What is kept on the phone: the workout in progress, finished workouts still
// to be sent, and a copy of the last loaded data for when there is no signal.
const KEYS = { workout: 'forkout-workout', outbox: 'forkout-outbox', cache: 'forkout-cache', section: 'forkout-section' };

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function write(key, value) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch { return false; }
}

export const readWorkout = () => read(KEYS.workout);
export const writeWorkout = workout => write(KEYS.workout, workout);
export const readOutbox = () => read(KEYS.outbox) ?? [];
export const writeOutbox = list => write(KEYS.outbox, list.length ? list : null);
export const readCache = () => read(KEYS.cache);
export const writeCache = data => write(KEYS.cache, data);
// The side of the Home last used on this device: gym or diet
export const readSection = () => read(KEYS.section) === 'diet' ? 'diet' : 'gym';
export const writeSection = section => write(KEYS.section, section);
