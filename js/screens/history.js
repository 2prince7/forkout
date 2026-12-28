// Past workouts and how the weight of one exercise changed over time.
import { state, exerciseById } from '../state.js';
import { $, esc, formatKg, formatDuration, plural, backTo } from '../ui.js';

const FIRST_ROWS = 15;
// grey shapes in place of the chart and the list, while they load
const PLACEHOLDER = `<div role="status" aria-label="Caricamento"><div class="blank" style="height:330px"></div>${'<div class="blank" style="height:68px"></div>'.repeat(4)}</div>`;
const date = (time, options) => new Date(time).toLocaleDateString('it-IT', options);
const shortDate = time => date(time, { day: 'numeric', month: 'short', ...(new Date(time).getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });

export function historyScreen() {
  const { history, waiting } = state;
  const notice = waiting ? `<div class="notice" style="margin-top:16px"><p>${plural(waiting, 'allenamento salvato', 'allenamenti salvati')} su questo dispositivo, non ancora in questo elenco.</p><button class="link" data-action="sendWaiting">Invia ora</button></div>` : '';
  const page = content => `<div class="pad">${backTo('settings', 'Impostazioni')}<h1>Storico</h1>${notice}${content}</div>`;
  if (!history) return page(state.historyFailed
    ? '<p style="margin:12px 0 18px">Per vedere lo storico serve la connessione.</p><button class="main" data-action="loadHistory">Riprova</button>'
    : PLACEHOLDER);
  if (!history.length) return page('<p style="margin-top:12px">Qui troverai gli allenamenti salvati e come cambiano i pesi.</p>');

  const { sessionId, allSessions } = state.view, shown = allSessions ? history : history.slice(0, FIRST_ROWS);
  return page(`<div class="past"><div class="weights">${weightSection()}</div><div>
    <h2 class="section">Allenamenti</h2>
    <ul class="rows">${shown.map(s => `
      <li class="fold"><button data-action="openSession" data-id="${s.id}" aria-expanded="${s.id === sessionId}">
        <span class="icon letter" aria-hidden="true">${esc((s.name ?? 'Allenamento').trim()[0])}</span><span><b>${esc(s.name ?? 'Allenamento')}</b><span class="dim small">${date(s.startedAt, { weekday: 'long', day: 'numeric', month: 'long' })}</span></span><span class="num">${s.minutes} min</span></button>
        ${s.id === sessionId ? `<div>${s.exercises.map(e => `<p class="done-exercise">${esc(exerciseById(e.id)?.name)}<span class="dim small">${describeDone(e.sets)}</span></p>`).join('')}</div>` : ''}</li>`).join('')}</ul>
    ${shown.length < history.length ? '<p class="apart"><button class="ghost" data-action="showAllSessions">Mostra tutti</button></p>' : ''}</div></div>`);
}

// "3 × 8, 60 kg" when all the sets are the same, otherwise one by one
function describeDone(sets) {
  const amount = s => s.duration_sec ? formatDuration(s.duration_sec) : s.reps, first = sets[0];
  if (sets.every(s => amount(s) === amount(first) && s.weight_kg === first.weight_kg))
    return `${sets.length} × ${amount(first)}${first.weight_kg == null ? '' : `, ${formatKg(first.weight_kg)} kg`}`;
  return sets.map(s => `${s.weight_kg == null ? '' : formatKg(s.weight_kg) + ' kg × '}${amount(s)}`).join(' · ');
}

// ---------- Weight over time ----------
const topWeight = sets => Math.max(...sets.map(s => s.weight_kg ?? -1));

// Heaviest set of every workout, from the oldest to the latest.
function weightPoints(exerciseId) {
  return state.history.map(s => ({ time: s.startedAt, sets: s.exercises.find(e => e.id === exerciseId)?.sets }))
    .filter(p => p.sets && topWeight(p.sets) >= 0).map(p => ({ time: p.time, kg: topWeight(p.sets) })).reverse();
}

const byName = (a, b) => a.name.localeCompare(b.name, 'it');
function weightSection() {
  const ids = [...new Set(state.history.flatMap(s => s.exercises.filter(e => topWeight(e.sets) >= 0).map(e => e.id)))];
  if (!ids.length) return '';
  if (!ids.includes(state.view.chartId)) state.view.chartId = ids[0]; // the first one of the latest workout
  const { chartId } = state.view, points = weightPoints(chartId), first = points[0], last = points.at(-1);
  const change = Math.round((last.kg - first.kg) * 100) / 100;
  return `<div class="card padded" style="margin-top:16px">
    <label class="field" style="margin-top:0">Esercizio<select id="chart-exercise" data-field="chartExercise">${ids.map(exerciseById).filter(Boolean).sort(byName).map(e => `<option value="${e.id}" ${e.id === chartId ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</select></label>
    <p class="weight-now" style="margin-top:16px"><span class="num">${formatKg(last.kg)} kg</span> ${points.length > 1 ? `<b>${change ? (change > 0 ? '+' : '−') + formatKg(Math.abs(change)) + ' kg' : 'Stabile'}</b> <span class="dim">dal ${shortDate(first.time)}</span>` : `<span class="dim">${shortDate(first.time)}</span>`}</p>
    ${points.length > 1 ? `<p class="dim small">Peso più alto di ogni allenamento.</p><div id="chart">${weightChart(points)}</div>` : '<p class="dim small">Il grafico appare dal secondo allenamento con questo esercizio.</p>'}</div>`;
}

const W = 350, H = 190, LEFT = 44, RIGHT = 326, TOP = 40, BOTTOM = 150;
const chartX = (points, i) => LEFT + (points[i].time - points[0].time) / (points.at(-1).time - points[0].time || 1) * (RIGHT - LEFT);

function weightChart(points, chosen = points.length - 1) {
  const low = Math.min(...points.map(p => p.kg)), high = Math.max(...points.map(p => p.kg));
  const x = i => chartX(points, i), y = kg => high === low ? (TOP + BOTTOM) / 2 : BOTTOM - (kg - low) / (high - low) * (BOTTOM - TOP);
  const cx = x(chosen), cy = y(points[chosen].kg), anchor = cx < 90 ? 'start' : cx > W - 90 ? 'end' : 'middle';
  const labelX = anchor === 'start' ? LEFT : anchor === 'end' ? W : cx;
  const middle = points.length > 12 ? [] : points.map((p, i) => i).filter(i => i !== chosen);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Da ${formatKg(points[0].kg)} a ${formatKg(points.at(-1).kg)} chili in ${points.length} allenamenti">
    ${[...new Set([low, high])].map(kg => `<path class="grid" d="M${LEFT - 8} ${y(kg)}H${W}"/><text x="${LEFT - 14}" y="${y(kg) + 5}" text-anchor="end">${formatKg(kg)}</text>`).join('')}
    <path class="cross" d="M${cx} ${TOP - 16}V${BOTTOM + 12}"/>
    <defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-opacity=".34"/><stop offset="1" stop-opacity="0"/></linearGradient></defs>
    <path class="area" d="M${points.map((p, i) => `${x(i).toFixed(1)} ${y(p.kg).toFixed(1)}`).join('L')}V${BOTTOM + 12}H${LEFT}Z"/>
    <polyline points="${points.map((p, i) => `${x(i).toFixed(1)},${y(p.kg).toFixed(1)}`).join(' ')}"/>
    ${middle.map(i => `<circle cx="${x(i)}" cy="${y(points[i].kg)}" r="4"/>`).join('')}<circle cx="${cx}" cy="${cy}" r="7"/>
    <text class="chosen" x="${labelX}" y="16" text-anchor="${anchor}">${formatKg(points[chosen].kg)} kg<tspan class="when"> ${shortDate(points[chosen].time)}</tspan></text>
    <text x="${LEFT}" y="${H - 6}">${shortDate(points[0].time)}</text><text x="${W}" y="${H - 6}" text-anchor="end">${shortDate(points.at(-1).time)}</text></svg>`;
}

// Shows the workout closest to the finger.
export function pointAtChart(event) {
  const svg = $('#chart svg'), box = svg.getBoundingClientRect(), points = weightPoints(state.view.chartId);
  const at = (event.clientX - box.left) / box.width * W, distance = i => Math.abs(chartX(points, i) - at);
  const nearest = points.reduce((best, p, i) => distance(i) < distance(best) ? i : best, 0);
  $('#chart').innerHTML = weightChart(points, nearest);
}
