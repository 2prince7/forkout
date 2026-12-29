// The workout in progress. It lives on the phone and is sent to Supabase
// only when it is finished, so it works without signal.
import { state, exerciseById } from './state.js';
import { readWorkout, writeWorkout } from './storage.js';

export const workout = () => state.workout;
export const currentExercise = () => state.workout.exercises[state.workout.index];
export const currentSet = () => currentExercise().sets[state.workout.setIndex];
export const saveWorkout = () => writeWorkout(state.workout);

export function restoreWorkout(userId) {
  const saved = readWorkout();
  state.workout = saved?.userId === userId ? saved : null;
}

const firstOpenSet = exercise => exercise.sets.findIndex(s => !s.done);

export function startWorkout(day, userId) {
  state.workout = {
    id: crypto.randomUUID(), userId, dayId: day.id, dayName: day.name,
    startedAt: Date.now(), endedAt: null, index: 0, setIndex: 0, rest: null, hold: null, choices: {},
    // a copy of the day: editing the program meanwhile does not touch the workout
    exercises: day.exercises.map(item => {
      const { name, muscle_group, equipment, notes, video_url } = exerciseById(item.exercise_id);
      return {
        itemId: item.id, exerciseId: item.exercise_id, name, muscle_group, equipment, rest: item.rest_sec, notes, video_url,
        sets: item.sets.map(s => ({
          reps: s.duration_sec ? null : s.reps_max ?? s.reps_min, duration: s.duration_sec, weight: s.weight_kg,
          target: s.duration_sec ? null : s.reps_max ? `${s.reps_min}–${s.reps_max}` : null,
          planned: { reps: s.duration_sec ? null : s.reps_max ?? s.reps_min, weight: s.weight_kg, duration: s.duration_sec }, done: false, doneAt: null, restTaken: null,
        })),
      };
    }),
  };
}

// The next exercise with sets to do, starting from here and then from the top.
export function nextExercise() {
  const { exercises, index } = state.workout;
  return [...exercises.slice(index + 1), ...exercises.slice(0, index)].find(e => firstOpenSet(e) >= 0);
}

// Marks the current set as done and starts its rest. The set stays open until the rest ends.
export function completeSet(at = Date.now()) {
  const w = state.workout, exercise = currentExercise(), set = currentSet(), index = w.setIndex;
  Object.assign(set, { done: true, doneAt: at });
  w.hold = null;
  w.weightBefore = set.weight;
  const next = firstOpenSet(exercise), following = exercise.sets[next];
  // a changed weight carries on to the next set, if both had the same planned weight
  if (next > index && following.planned.weight === set.planned.weight) following.weight = set.weight;
  if (next < 0 && !nextExercise()) { w.setIndex = -1; w.rest = null; return 'finished'; }
  w.rest = exercise.rest ? { startedAt: at, endsAt: at + exercise.rest * 1000, length: exercise.rest, small: true, of: [w.index, index] } : null;
  // without a rest go straight on
  if (!w.rest) next < 0 ? goToExercise(w.exercises.indexOf(nextExercise()) - w.index) : w.setIndex = next;
  return 'next';
}

// Opens a set to do or to correct. A done set stays done, so looking at it loses nothing.
export function openSet(index) {
  leaveSet();
  Object.assign(state.workout, { hold: null, setIndex: index });
  state.workout.weightBefore = currentSet().weight;
}

// Folds a done set and goes back to the one to do, if there is one.
export function closeSet() {
  leaveSet();
  state.workout.setIndex = firstOpenSet(currentExercise());
}

// A weight corrected in a done set carries on to the next one, as when the set is done.
function leaveSet() {
  const w = state.workout, { sets } = currentExercise(), set = currentSet(), next = firstOpenSet(currentExercise());
  if (set?.done && next > 0 && sets[next - 1] === set && set.weight !== w.weightBefore && sets[next].planned.weight === set.planned.weight) sets[next].weight = set.weight;
}

// The set is to do again, with the values of the program. Returns how to undo it.
export function resetSet() {
  const w = state.workout, { rest } = w, set = currentSet(), before = { ...set }, { reps = set.reps, weight, duration } = set.planned;
  Object.assign(set, { reps, weight, duration, done: false, doneAt: null, restTaken: null });
  if (rest && w.exercises[rest.of[0]].sets[rest.of[1]] === set) w.rest = null; // its rest goes too
  return () => { Object.assign(set, before); w.rest ??= rest; };
}

// Closes the rest and records how long it really was. Its set folds and the next one opens.
// "auto" is a rest that ran out: a different set, opened meanwhile, is left as it is.
export function endRest(at = Date.now(), auto = false) {
  const { rest, exercises } = state.workout;
  if (!rest) return;
  const set = exercises[rest.of[0]].sets[rest.of[1]];
  set.restTaken = Math.min(3600, Math.round((at - rest.startedAt) / 1000));
  state.workout.rest = null;
  if (currentSet()?.done && (!auto || currentSet() === set)) closeSet();
}

export function goToExercise(step) {
  const w = state.workout;
  leaveSet();
  w.hold = null;
  w.index = Math.max(0, Math.min(w.exercises.length - 1, w.index + step));
  w.setIndex = firstOpenSet(currentExercise());
}

// Differences between the program and what was done, grouped by exercise and value.
// Increases start ticked, decreases do not.
export function weightChanges() {
  const items = new Map(state.programs.flatMap(p => p.days).flatMap(d => d.exercises).map(e => [e.id, e]));
  const groups = new Map();
  for (const exercise of state.workout.exercises) {
    exercise.sets.forEach((set, i) => {
      const planned = items.get(exercise.itemId)?.sets[i];
      if (!set.done || !planned) return;
      const timed = !!planned.duration_sec && !!set.duration;
      const before = timed ? planned.duration_sec : planned.weight_kg, after = timed ? set.duration : set.weight;
      if (after == null || after === before) return;
      const key = [exercise.itemId, before, after].join();
      if (!groups.has(key)) groups.set(key, { key, itemId: exercise.itemId, name: exercise.name, before, after, unit: timed ? 's' : 'kg', sets: [], checked: state.workout.choices[key] ?? after > (before ?? 0) });
      groups.get(key).sets.push(i + 1);
    });
  }
  return [...groups.values()];
}

// Closes the workout: updates the program on screen and returns what must be sent.
export function closeWorkout() {
  const w = state.workout, confirmed = [];
  const items = new Map(state.programs.flatMap(p => p.days).flatMap(d => d.exercises).map(e => [e.id, e]));
  for (const change of weightChanges().filter(c => c.checked)) {
    for (const number of change.sets) {
      items.get(change.itemId).sets[number - 1][change.unit === 's' ? 'duration_sec' : 'weight_kg'] = change.after;
      confirmed.push([change.itemId, number]);
    }
  }
  const days = state.programs.find(p => p.is_active)?.days ?? [], done = days.findIndex(d => d.id === w.dayId);
  if (done >= 0) state.nextDayId = days[(done + 1) % days.length].id;
  state.lastWorkout = { dayId: w.dayId, name: w.dayName, startedAt: w.startedAt };
  state.workout = null;
  return {
    id: w.id, userId: w.userId, dayId: w.dayId, startedAt: w.startedAt, endedAt: Math.max(w.startedAt, w.endedAt ?? Date.now()), confirmed,
    sets: w.exercises.flatMap(e => e.sets.map((s, i) => ({ ...s, itemId: e.itemId, exerciseId: e.exerciseId, number: i + 1 }))).filter(s => s.done)
      .map(({ itemId, exerciseId, number, reps, duration, weight, restTaken, doneAt }) => ({ itemId, exerciseId, number, reps, duration, weight, restTaken, doneAt })),
  };
}

// Called several times a second. Timers store the time they end at, so they
// are still right after the phone was locked. Returns true if a set or a rest just ended.
// A rest waits while a field is being edited, or the text would be lost.
export function checkTimers(typing) {
  const w = state.workout, now = Date.now();
  if (w?.hold && now >= w.hold.endsAt) return completeSet(w.hold.endsAt);
  if (!w?.rest || now < w.rest.endsAt || typing) return false;
  endRest(w.rest.endsAt, true);
  return 'rested';
}
