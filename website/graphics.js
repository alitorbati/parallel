// Draws the concept graphics with the app's line style: a 24-hour line of 48 half-hour
// slots, solid for working hours, dashes for mornings/evenings, dots for night,
// and a dot for the handle. Everything uses currentColor, so it follows light/dark mode.

const NS = 'http://www.w3.org/2000/svg';
const W = 300;            // line width in the viewBox
const SLOTS = 48;
const CW = W / SLOTS;     // one half-hour slot

function el(name, attrs, parent) {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
}

// What someone is doing at a local hour (0–24).
function kind(hour) {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 9 && h < 18) return 'work';
  if ((h >= 7 && h < 9) || (h >= 18 && h < 22)) return 'shoulder';
  return 'night';
}

// A 24-hour line at height y whose first slot starts at local hour `start`.
function line(svg, y, start, opts = {}) {
  const g = el('g', { class: 'line' }, svg);
  const x0 = opts.x0 ?? 0, cw = opts.cw ?? CW, slots = opts.slots ?? SLOTS;
  let i = 0;
  while (i < slots) {
    const k = kind(start + i / 2);
    if (k === 'work') {
      let j = i;
      while (j < slots && kind(start + j / 2) === 'work') j++;
      el('line', { x1: x0 + i * cw + 1, y1: y, x2: x0 + j * cw - 1, y2: y, class: 'solid' }, g);
      i = j;
      continue;
    }
    if (k === 'shoulder') {
      el('line', { x1: x0 + i * cw, y1: y, x2: x0 + i * cw + cw - 2, y2: y, class: 'dash' }, g);
    } else {
      el('circle', { cx: x0 + i * cw + (cw - 2) / 2, cy: y, r: 1 }, g);
    }
    i++;
  }
  return g;
}

function handle(svg, x, y) {
  return el('circle', { cx: x, cy: y, r: 4.5, class: 'handle' }, svg);
}

function label(svg, x, y, text, anchor = 'start') {
  const t = el('text', { x, y, 'text-anchor': anchor }, svg);
  t.textContent = text;
  return t;
}

// Example team: me now at 3 PM, Tom 8 hours ahead, Kenji 17 hours ahead. 3 PM puts
// my dot well right of center in "My day", so it reads clearly against "My now".
const NOW = 15;
const TEAM = [0, 8, 17];

// 1. Legend: what each pattern means.
(function legend() {
  const svg = document.getElementById('g-legend');
  const rows = [['work', 'Working hours'], ['shoulder', 'Mornings and evenings'], ['night', 'Night']];
  rows.forEach(([k, text], r) => {
    const y = 13 + r * 26;
    const g = el('g', { class: 'line' }, svg);
    for (let i = 0; i < 12; i++) {
      const x = i * CW;
      if (k === 'work') { if (i === 0) el('line', { x1: 1, y1: y, x2: 12 * CW - 1, y2: y, class: 'solid' }, g); }
      else if (k === 'shoulder') el('line', { x1: x, y1: y, x2: x + CW - 2, y2: y, class: 'dash' }, g);
      else el('circle', { cx: x + (CW - 2) / 2, cy: y, r: 1 }, g);
    }
    label(svg, 12 * CW + 16, y + 4.5, text);
  });
})();

// Three people's lines, with handles. `layout` decides where each line starts and where
// its dot sits; `shift` moves the dots by that many hours (from dragging).
function team(svg, layout, shift = 0) {
  svg.replaceChildren();
  const pos = h => ((h % 24) + 24) % 24 / 24 * W;   // x for an hour along a midnight-to-midnight line
  TEAM.forEach((o, r) => {
    const y = 13 + r * 30;
    let start, x;
    if (layout === 'centered') { start = NOW + o - 12; x = W / 2 + shift / 24 * W; }
    if (layout === 'myDay')    { start = o;            x = pos(NOW + shift); }
    if (layout === 'allDays')  { start = 0;            x = pos(NOW + o + shift); }
    line(svg, y, start);
    handle(svg, x, y);
  });
}

// 2. Drag: drag along the lines and every dot moves together, in half-hour steps;
// let go and they snap back to now, like the app.
(function drag() {
  const svg = document.getElementById('g-drag');
  let shift = 0;
  const draw = () => team(svg, 'centered', shift);
  const toShift = e => {
    const r = svg.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width * W;
    const h = Math.round((x - W / 2) / W * 24 * 2) / 2;   // snap to half hours
    return Math.max(-12, Math.min(11.5, h));
  };
  let dragging = false;
  svg.addEventListener('pointerdown', e => {
    dragging = true;
    try { svg.setPointerCapture(e.pointerId); } catch {}   // keep getting moves outside the graphic
    svg.classList.add('dragging');
    shift = toShift(e); draw();
  });
  svg.addEventListener('pointermove', e => {
    if (!dragging) return;
    shift = toShift(e); draw();
  });
  const end = () => { dragging = false; svg.classList.remove('dragging'); shift = 0; draw(); };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
  draw();
})();

// 3. Layouts: the same three lines; the options below switch between the app's layouts.
(function layouts() {
  const svg = document.getElementById('g-layouts');
  const buttons = document.querySelectorAll('.modes button');
  const select = mode => {
    team(svg, mode);
    buttons.forEach(b => b.setAttribute('aria-checked', b.dataset.mode === mode));
  };
  buttons.forEach(b => b.addEventListener('click', () => select(b.dataset.mode)));
  select('allDays');
})();
