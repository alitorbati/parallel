// Draws the concept graphics with the app's line style: a 24-hour line of 48 half-hour
// slots, solid for the day, dashes for mornings/evenings, dots for night,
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

function label(svg, x, y, text, anchor = 'start') {
  const t = el('text', { x, y, 'text-anchor': anchor }, svg);
  t.textContent = text;
  return t;
}

// Example team: me now at 3 PM, Tom 8 hours ahead, Kenji 17 hours ahead. 3 PM puts
// my dot well right of center in "My day", so it reads clearly against "My now".
const NOW = 15;
const TEAM = [['Me', null, 0], ['Tom', 'London', 8], ['Kenji', 'Tokyo', 17]];

// Rows as in the app: a label line above each 24-hour line.
const ROW = 44;
const textY = r => r * ROW + 14;
const lineY = r => r * ROW + 30;

// The day at `hour` hours after my midnight today, as the app says it.
function dayText(hour) {
  return ['Yesterday', 'Today', 'Tomorrow'][Math.floor(hour / 24) + 1] ?? '';
}

// The detail before the time, as in the app. At rest: the day (only if it isn't mine)
// and the offset from me, or my time zone for me. While dragging: just the day.
function detailText(offset, shift, dragging) {
  const local = NOW + offset + shift;
  if (dragging) return dayText(local);
  if (offset === 0) return 'PST';
  const day = Math.floor(local / 24) !== Math.floor((NOW + shift) / 24) ? dayText(local) : null;
  return [day, `+${offset}h`].filter(Boolean).join(' · ');
}

function timeText(hour) {
  const h = ((hour % 24) + 24) % 24, hh = Math.floor(h), m = Math.round((h - hh) * 60);
  return `${hh % 12 || 12}:${String(m).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`;
}

// Where a row's line starts (local hour) and where its dot sits, for a layout and a
// drag of `shift` hours.
function place(layout, offset, shift) {
  const pos = h => ((h % 24) + 24) % 24 / 24 * W;   // x for an hour along a midnight-to-midnight line
  if (layout === 'centered') return { start: NOW + offset - 12, x: W / 2 + shift / 24 * W };
  if (layout === 'myDay')    return { start: offset,            x: pos(NOW + shift) };
  return                            { start: 0,                 x: pos(NOW + offset + shift) };
}

// The patterns, each named where the app shows the time.
function patterns(svg) {
  [['work', 'Day'], ['shoulder', 'Mornings and evenings'], ['night', 'Night']].forEach(([k, text], r) => {
    const y = lineY(r);
    const g = el('g', { class: 'line' }, svg);
    if (k === 'work') el('line', { x1: 1, y1: y, x2: W - 1, y2: y, class: 'solid' }, g);
    for (let i = 0; k !== 'work' && i < SLOTS; i++) {
      const x = i * CW;
      if (k === 'shoulder') el('line', { x1: x, y1: y, x2: x + CW - 2, y2: y, class: 'dash' }, g);
      else el('circle', { cx: x + (CW - 2) / 2, cy: y, r: 1 }, g);
    }
    label(svg, W, textY(r), text, 'end').classList.add('hi');
  });
}

// Three people's lines with dots, names and times, as in the app. Dragging along a line
// puts its dot under the pointer, in half-hour steps, and every other dot and time moves
// with it; letting go snaps back to now. Returns a function that changes the layout.
// `focus` is what this demo is about, drawn in the text color; the rest is muted:
// 'time' (dots, times and details) or 'lines' (lines and dots).
function team(svg, focus) {
  const tone = part => (focus === 'time' ? ['dot', 'time'] : ['line', 'dot']).includes(part) ? 'hi' : 'lo';
  let layout = 'centered', shift = 0, dragging = false, row = 0;

  function draw() {
    svg.replaceChildren();
    TEAM.forEach(([name, city, offset], r) => {
      const { start, x } = place(layout, offset, shift);
      line(svg, lineY(r), start).classList.add(tone('line'));
      el('circle', { cx: x, cy: lineY(r), r: 4.5, class: 'handle ' + tone('dot') }, svg);
      const t = label(svg, 0, textY(r), '');
      t.classList.add('lo');
      t.textContent = city ? `${name} ${city}` : name;
      const right = label(svg, W, textY(r), '', 'end');
      right.classList.add(tone('time'));
      el('tspan', {}, right).textContent = detailText(offset, shift, dragging) + '  ';
      el('tspan', { class: 'time' }, right).textContent = timeText(NOW + offset + shift);
    });
  }

  const point = e => {
    const r = svg.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * 124 };
  };
  const toShift = x => {
    const base = place(layout, TEAM[row][2], 0).x;
    const lo = -base / W * 24, hi = (W - base) / W * 24 - 0.5;
    return Math.max(lo, Math.min(hi, Math.round((x - base) / W * 48) / 2));
  };
  svg.addEventListener('pointerdown', e => {
    const p = point(e);
    row = Math.max(0, Math.min(2, Math.floor(p.y / ROW)));
    dragging = true;
    try { svg.setPointerCapture(e.pointerId); } catch {}   // keep getting moves outside the graphic
    svg.classList.add('dragging');
    shift = toShift(p.x); draw();
  });
  svg.addEventListener('pointermove', e => {
    if (!dragging) return;
    shift = toShift(point(e).x); draw();
  });
  const end = () => {
    if (!dragging) return;
    dragging = false; svg.classList.remove('dragging'); shift = 0; draw();
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);

  draw();
  return mode => { layout = mode; shift = 0; draw(); };
}

// 1. See the day.
patterns(document.getElementById('g-legend'));

// 2. Drag to plan.
team(document.getElementById('g-drag'), 'time');

// 3. Pick a perspective: the same, with the layout options under it.
(function layouts() {
  const setLayout = team(document.getElementById('g-layouts'), 'lines');
  const buttons = document.querySelectorAll('.modes button');
  const select = mode => {
    setLayout(mode);
    buttons.forEach(b => b.setAttribute('aria-checked', b.dataset.mode === mode));
  };
  buttons.forEach(b => b.addEventListener('click', () => select(b.dataset.mode)));
  select('allDays');
})();

// 4. Add anyone: types a name, then a city that completes as if a suggestion was picked,
// and the preview row under the fields fills in, like the app's add form. Then it clears
// and plays again with the next person. Not interactive.
(function typing() {
  const fig = document.querySelector('.typing');
  const svg = document.getElementById('g-add');
  const name = fig.querySelector('[data-field="name"]'), city = fig.querySelector('[data-field="city"]');
  const people = [
    ['Sam', 'Lisb', 'Lisbon, Portugal', 8],
    ['Ana', 'São P', 'São Paulo, Brazil', 5],
    ['Jin', 'Seo', 'Seoul, South Korea', 17],
  ];
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const focus = f => [name, city].forEach(x => x.classList.toggle('active', x === f));
  const set = (f, text) => { f.querySelector('.value').textContent = text; };

  // The preview: the name (or "Name"), the city (or "City"); once there's a city, its line,
  // dot, offset and time.
  function preview(who, place, offset) {
    svg.replaceChildren();
    const t = label(svg, 0, 14, '');
    el('tspan', { class: who ? 'hi' : 'lo' }, t).textContent = who || 'Name';
    el('tspan', { class: 'lo' }, t).textContent = ' ' + (place ? place.split(',')[0] : 'City');
    if (offset == null) {
      label(svg, W, 14, '–:–', 'end');
      line(svg, 30, NOW - 12).classList.add('lo');
      svg.lastChild.style.opacity = 0.35;
      return;
    }
    const right = label(svg, W, 14, '', 'end');
    el('tspan', { class: 'lo' }, right).textContent = detailText(offset, 0, false) + '  ';
    el('tspan', { class: 'hi' }, right).textContent = timeText(NOW + offset);
    line(svg, 30, NOW + offset - 12);
    el('circle', { cx: W / 2, cy: 30, r: 4.5, class: 'handle hi' }, svg);
  }

  async function type(f, text) {
    for (const ch of text) { set(f, f.querySelector('.value').textContent + ch); await sleep(90 + Math.random() * 80); }
  }

  async function play(i) {
    const [who, typed, place, offset] = people[i];
    set(name, ''); set(city, ''); svg.classList.add('hidden');
    focus(name);
    await sleep(700);
    preview('', '', null); svg.classList.remove('hidden');
    await type(name, who);
    preview(who, '', null);
    await sleep(500);
    focus(city);
    await sleep(400);
    await type(city, typed);
    await sleep(450);
    set(city, place);          // a suggestion picked
    focus(null);
    preview(who, place, offset);
    await sleep(3200);
    svg.classList.add('hidden');
    await sleep(300);
  }

  // Reduced motion: just the finished form.
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const [who, , place, offset] = people[0];
    set(name, who); set(city, place); preview(who, place, offset);
    return;
  }
  // Only play while it's on screen.
  let running = false, visible = false;
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !running) (async () => {
      running = true;
      for (let i = 0; visible; i = (i + 1) % people.length) await play(i);
      running = false;
    })();
  }).observe(fig);
})();
