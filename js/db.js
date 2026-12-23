// Tutto il dialogo con Supabase sta in questo file.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { detectSessionInUrl: false } });
export const auth = client.auth;

// supabase-js non lancia errori: li restituisce. Qui li trasformiamo in eccezioni.
async function run(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

const byOrder = (a, b) => a.sort_order - b.sort_order;

// Scarica catalogo e schede. Le schede arrivano già annidate:
// program → program_day → program_exercise → program_set
export async function loadAll() {
  const [exercises, programs, next] = await Promise.all([
    run(client.from('exercise').select('id, name, muscle_group, equipment, notes, archived_at')),
    run(client.from('program').select(`id, name, is_active, created_at,
      days:program_day(id, name, sort_order,
        exercises:program_exercise(id, exercise_id, sort_order, rest_sec, notes,
          sets:program_set(set_number, reps_min, reps_max, duration_sec, weight_kg)))`).order('created_at')),
    run(client.rpc('next_program_day', {}, { get: true }).maybeSingle()),
  ]);
  for (const program of programs) {
    program.days.sort(byOrder);
    for (const day of program.days) {
      day.exercises.sort(byOrder);
      for (const item of day.exercises) item.sets.sort((a, b) => a.set_number - b.set_number);
    }
  }
  return { exercises, programs, nextDayId: next?.id ?? null };
}

// ---------- Salvataggi ----------
// Vanno in fila, uno dopo l'altro, così arrivano nell'ordine in cui li hai fatti.
let queue = Promise.resolve();
let onError = () => {};
export const onSaveError = handler => { onError = handler; };
function save(job) {
  queue = queue.then(job).catch(error => onError(error));
  return queue;
}

export const insertRow = (table, row) => save(() => run(client.from(table).insert(row)));
export const updateRow = (table, id, changes) => save(() => run(client.from(table).update(changes).eq('id', id)));
export const deleteRow = (table, id) => save(() => run(client.from(table).delete().eq('id', id)));

// Riscrive le serie di un esercizio e toglie quelle in più.
export const saveSets = (programExerciseId, sets) => {
  const rows = sets.map((s, i) => ({
    program_exercise_id: programExerciseId, set_number: i + 1,
    reps_min: s.reps_min, reps_max: s.reps_max, duration_sec: s.duration_sec, weight_kg: s.weight_kg,
  }));
  return save(async () => {
    await run(client.from('program_set').upsert(rows, { onConflict: 'program_exercise_id,set_number' }));
    await run(client.from('program_set').delete().eq('program_exercise_id', programExerciseId).gt('set_number', rows.length));
  });
};

// Salva la nuova posizione delle sole righe che si sono spostate.
export const saveOrder = (table, list) => {
  const moved = [];
  list.forEach((row, i) => { if (row.sort_order !== i + 1) { row.sort_order = i + 1; moved.push([row.id, i + 1]); } });
  return save(() => Promise.all(moved.map(([id, sort_order]) => run(client.from(table).update({ sort_order }).eq('id', id)))));
};

// Il database accetta una sola scheda attiva: prima spegne l'altra, poi accende questa.
export const activateProgram = id => save(async () => {
  await run(client.from('program').update({ is_active: false }).eq('is_active', true));
  await run(client.from('program').update({ is_active: true }).eq('id', id));
});
