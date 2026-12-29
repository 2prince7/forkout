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

// Marks the current set as done, moves to the next one and starts the rest.
export function completeSet(at = Date.now()) {
  const w = state.workout, exercise = currentExercise(), set = currentSet();
  Object.assign(set, { done: true, doneAt: at });
  w.hold = null;
  let next = firstOpenSet(exercise);
  if (next >= 0) {
    // a changed weight carries on to the next set, if both had the same planned weight
    const following = exercise.sets[next];
    if (next > exercise.sets.indexOf(set) && following.planned.weight === set.planned.weight) following.weight = set.weight;
  } else {
    // exercise finished: its rest is shown here, without one go straight to the next exercise
    const open = nextExercise();
    if (!open) { w.setIndex = -1; w.rest = null; return 'finished'; }
    if (!exercise.rest) {
      w.index = w.exercises.indexOf(open);
      next = firstOpenSet(open);
    }
  }
  w.setIndex = next;
  w.rest = exercise.rest ? { startedAt: at, endsAt: at + exercise.rest * 1000, length: exercise.rest, small: true, of: [w.exercises.indexOf(exercise), exercise.sets.indexOf(set)] } : null;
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

// Closes the rest and records how long it really was.
export function closeRest() {
  const { rest, exercises } = state.workout;
  if (rest) exercises[rest.of[0]].sets[rest.of[1]].restTaken = Math.min(3600, Math.round((Date.now() - rest.startedAt) / 1000));
  state.workout.rest = null;
}

// Closes the rest from the full screen, and shows the set to do.
export function endRest() {
  const { exercises } = state.workout;
  closeRest();
  // the rest is over: from a done set, go back to the one to do
  if (currentSet()?.done) closeSet();
  // or, if this exercise is finished, to the next one
  if (firstOpenSet(currentExercise()) < 0 && nextExercise()) goToExercise(exercises.indexOf(nextExercise()) - state.workout.index);
}

export function goToExercise(step) {
  const w = state.workout;
  leaveSet();
  if (w.rest?.endsAt <= Date.now()) closeRest(); // already over: no need to say it on another exercise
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
// are still right after the phone was locked. Returns true if a set just ended.
export function checkTimers() {
  const w = state.workout;
  if (!w) return false;
  return w.hold && Date.now() >= w.hold.endsAt ? completeSet(w.hold.endsAt) : false;
}
