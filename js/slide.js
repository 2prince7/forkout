// The selection slides from the old choice to the new one: in the menu of wide windows, in the days of the Home and in the rows of choices.
// The screens are drawn again at every change, so the position is read before drawing and the movement starts from there.
// Only "transform" changes while it moves, so the phone does not lay out the page again.
import { $ } from './ui.js';

const FRAMES = 28, TIME = 540, DAMPING = 7.5, WAVE = 7.2, OVERSHOOT = 4; // OVERSHOOT: at most 4 px past the arrival
const still = matchMedia('(prefers-reduced-motion: reduce)');
const spring = t => 1 - Math.exp(-DAMPING * t) * (Math.cos(WAVE * t) + DAMPING / WAVE * Math.sin(WAVE * t));

const groups = () => document.querySelectorAll('#sidebar, .segments, .day-switch');
const nameOf = group => group.id || group.querySelector('[data-action]')?.dataset.action;
// The middle of the selection inside its group, also halfway through a movement
function middle(group, mark) {
  const a = group.getBoundingClientRect(), b = mark.getBoundingClientRect();
  return b.width ? [b.left + b.width / 2 - a.left, b.top + b.height / 2 - a.top] : null;
}

export const readSelections = () => new Map([...groups()].map(group => {
  const mark = group.querySelector(':scope > .selection');
  return [nameOf(group), mark && middle(group, mark)];
}));

// Without "before" the selections are only put in place
export function drawSelections(before) {
  for (const group of groups()) {
    let mark = group.querySelector(':scope > .selection');
    const chosen = group.querySelector('[aria-pressed=true], [aria-current=page]');
    if (!chosen?.offsetWidth) { mark?.remove(); continue; }
    if (!mark) {
      mark = document.createElement('i');
      mark.className = 'selection';
      group.append(mark);
    }
    mark.getAnimations().forEach(animation => animation.cancel());
    for (const [side, value] of [['left', chosen.offsetLeft], ['top', chosen.offsetTop], ['width', chosen.offsetWidth], ['height', chosen.offsetHeight]]) mark.style[side] = value + 'px';
    const from = before?.get(nameOf(group));
    if (from && !still.matches) slide(mark, from, middle(group, mark));
  }
}

function slide(mark, from, to) {
  const [x, y] = [from[0] - to[0], from[1] - to[1]], distance = Math.hypot(x, y);
  if (distance < 1) return;
  const vertical = Math.abs(y) > Math.abs(x), length = vertical ? mark.offsetHeight : mark.offsetWidth, reach = Math.min(1, distance / (length * 2));
  mark.animate(Array.from({ length: FRAMES + 1 }, (_, i) => {
    if (i === FRAMES) return { transform: 'none' };
    const t = i / FRAMES, left = Math.max(-OVERSHOOT / distance, 1 - spring(t));
    const speed = Math.abs(spring(t + 0.02) - spring(Math.max(0, t - 0.02))) / 0.04;
    const long = 1 + speed * 0.085 * reach, thin = 1 - speed * 0.026 * reach; // it stretches while it runs
    return { transform: `translate(${x * left}px, ${y * left}px) scale(${vertical ? `${thin}, ${long}` : `${long}, ${thin}`})` };
  }), { duration: TIME, easing: 'linear' });
}

addEventListener('resize', () => drawSelections());
