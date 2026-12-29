// Page wiring. Reads the boxes, runs engine.check(), draws the list. Nothing leaves the page.
import { check, counts, repeats, countChars, countBytes } from './engine.js';
import { DEFAULTS } from './rules.js';
import { SAMPLE } from './sample.js';

const $ = (id) => document.getElementById(id);
const ids = ['title', 'brand', 'highlights', 'b1', 'b2', 'b3', 'b4', 'b5', 'description', 'backend', 'avoid',
  'lim-title', 'lim-highlights', 'lim-bullet', 'lim-description', 'lim-backend'];

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

const limit = (id, fallback) => {
  const n = parseInt($(id).value, 10);
  return n > 0 ? n : fallback;
};

function read() {
  return {
    title: $('title').value, brand: $('brand').value, highlights: $('highlights').value,
    bullets: ['b1', 'b2', 'b3', 'b4', 'b5'].map((x) => $(x).value),
    description: $('description').value, backend: $('backend').value, avoid: $('avoid').value,
    limits: {
      title: limit('lim-title', DEFAULTS.title), highlights: limit('lim-highlights', DEFAULTS.highlights),
      bullet: limit('lim-bullet', DEFAULTS.bullet), description: limit('lim-description', DEFAULTS.description),
      backend: limit('lim-backend', DEFAULTS.backend)
    }
  };
}

function live(inputId, outId) {
  const v = $(inputId).value.trim();
  $(outId).textContent = v ? `${countChars(v)} characters, ${countBytes(v)} bytes` : '';
}

function drawChecks(results) {
  const box = $('checks');
  box.replaceChildren();
  let group = '', ul;
  for (const x of results) {
    if (x.group !== group) {
      group = x.group;
      box.append(el('h3', '', group));
      ul = el('ul', 'checks');
      box.append(ul);
    }
    const li = el('li', x.status);
    li.append(el('span', 'badge', x.status));
    const msg = el('span', 'check-msg', x.msg);
    msg.append(el('span', 'tag', x.kind === 'amazon' ? 'Amazon rule' : 'Good practice'));
    if (x.verify) msg.append(el('span', 'tag verify', 'check this'));
    li.append(msg);
    ul.append(li);
  }
  const n = (s) => results.filter((x) => x.status === s).length;
  const sum = $('summary');
  sum.replaceChildren();
  sum.append(el('span', 'n-fail', `${n('fail')} fail`), el('span', 'n-warn', `${n('warn')} warn`), el('span', 'n-pass', `${n('pass')} pass`));
}

function drawCounts(rows) {
  const body = $('count-body');
  body.replaceChildren();
  for (const r of rows) {
    const tr = el('tr');
    tr.append(el('td', '', r.name), el('td', 'num', String(r.chars)), el('td', 'num', String(r.bytes)),
      el('td', 'num', `${r.limit} ${r.byBytes ? 'bytes' : 'chars'}`), el('td', '', r.over ? 'Over' : 'Within'));
    body.append(tr);
  }
}

function drawRepeats(input) {
  const all = [input.title, input.highlights, ...input.bullets, input.description].join(' ');
  const rep = repeats(all, 3).slice(0, 15);
  const ul = $('repeats');
  ul.replaceChildren();
  for (const [w, c] of rep) ul.append(el('li', c > 2 && input.title && repeats(input.title, 3).some(([t]) => t === w) ? 'over' : '', `${w} ×${c}`));
  $('repeats-wrap').hidden = !rep.length;
}

function run() {
  const input = read();
  live('title', 'live-title'); live('highlights', 'live-highlights'); live('backend', 'live-backend');
  const any = [input.title, input.highlights, input.description, input.backend, ...input.bullets].some((x) => x.trim());
  $('empty').hidden = any;
  $('results').hidden = !any;
  if (!any) return;
  drawChecks(check(input));
  drawCounts(counts(input));
  drawRepeats(input);
}

function fill(sample) {
  for (const id of ids) if (sample[id] !== undefined) $(id).value = sample[id];
  run();
}

for (const id of ids) $(id).addEventListener('input', run);
$('clear').addEventListener('click', () => { for (const id of ids) if (!id.startsWith('lim-')) $(id).value = ''; run(); });
$('sample').addEventListener('click', () => fill(SAMPLE.problems));
$('sample-hindi').addEventListener('click', () => fill(SAMPLE.hindi));
$('lim-reset').addEventListener('click', () => {
  $('lim-title').value = DEFAULTS.title; $('lim-highlights').value = DEFAULTS.highlights; $('lim-bullet').value = DEFAULTS.bullet;
  $('lim-description').value = DEFAULTS.description; $('lim-backend').value = DEFAULTS.backend; run();
});
run();
