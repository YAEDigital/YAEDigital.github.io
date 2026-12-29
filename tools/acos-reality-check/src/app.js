// Connects the page to the engine. Report text only ever reaches the page through textContent.
import { GROUPS, analyse, classify, flipSummary, groupCounts, readReport, skusToCsv } from './engine.js';
import { renderChart } from './chart.js';
import { advertisedRows, searchTermRows } from '../demo/demo-data.js';

const $ = (id) => document.getElementById(id);
const MAX_TABLE_ROWS = 200;
const MAX_TERM_ROWS = 25;
const SOURCE_URL = '';

const state = {
  analysis: null,
  isDemo: true,
  target: 0.3,
  filter: 'all',
  query: '',
  sort: { key: 'spend', descending: true },
};

// ---------- formatting ----------

function moneyFormat(currency) {
  try {
    if (currency) {
      return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency, maximumFractionDigits: 0 });
    }
  } catch { /* An unknown code falls through to a plain number. */ }
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
}
const money = (value) => moneyFormat(state.analysis.currency).format(value);
const whole = (value) => new Intl.NumberFormat('en-IN').format(Math.round(value));
const percent = (value) => (value === null || value === undefined ? 'No sales' : `${(value * 100).toFixed(1)}%`);
const plural = (count, word) => `${whole(count)} ${word}${count === 1 ? '' : 's'}`;

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

// ---------- the verdict ----------

function renderVerdict() {
  const a = state.analysis;
  const ownShare = a.totals.total > 0 ? a.totals.own / a.totals.total : 0;
  const haloPercent = Math.round(a.haloShare * 100);
  $('verdict-title').textContent = `${haloPercent}% of the sales credited to these ads came from other products.`;
  $('reported').textContent = percent(a.reportedAcos);
  $('direct').textContent = a.directAcos === null ? 'None' : percent(a.directAcos);

  const split = $('split');
  const own = element('span', 'own');
  const halo = element('span', 'halo');
  own.style.width = `${ownShare * 100}%`;
  halo.style.width = `${a.haloShare * 100}%`;
  split.replaceChildren(own, halo);
  split.setAttribute('aria-label', `Attributed sales: ${Math.round(ownShare * 100)}% own product, ${haloPercent}% other products`);

  const legend = $('split-legend');
  legend.replaceChildren();
  for (const [kind, label, value] of [['own', 'Advertised product', a.totals.own], ['halo', 'Other products (halo)', a.totals.halo]]) {
    const key = element('span', 'key');
    key.append(element('span', `swatch ${kind}`), `${label} `, element('b', '', money(value)));
    legend.append(key);
  }
  $('totals-line').textContent = `${money(a.totals.spend)} spend, ${money(a.totals.total)} attributed sales, ${plural(a.skus.length, 'advertised SKU')}.`;
}

// ---------- the target ----------

function renderTarget() {
  const { skus } = state.analysis;
  const flip = flipSummary(skus, state.target);
  const t = `${Math.round(state.target * 100)}%`;
  $('target-output').textContent = t;
  $('pass-reported').textContent = whole(flip.passReported);
  $('pass-direct').textContent = whole(flip.passDirect);
  $('flip-spend').textContent = money(flip.flippedSpend);
  $('flip-sentence').textContent = flip.flipped > 0
    ? `At ${t}, ${plural(flip.passReported, 'SKU')} pass on reported ACOS but only ${whole(flip.passDirect)} on direct. The other ${whole(flip.flipped)} rely on halo, and they carry ${money(flip.flippedSpend)} of spend.`
    : `At ${t}, every SKU that passes on reported ACOS also passes on direct ACOS.`;
}

// ---------- the map ----------

const MAP_GROUPS = ['stands', 'halo', 'losing', 'otherOnly', 'thin'];

function renderLegend() {
  const legend = $('legend');
  legend.replaceChildren();
  for (const key of MAP_GROUPS) {
    const item = element('span', 'key');
    item.append(element('span', `mark ${key}`), GROUPS[key].label);
    legend.append(item);
  }
}

function drawChart() {
  const a = state.analysis;
  renderChart($('chart'), $('tooltip'), { skus: a.skus, target: state.target, minClicks: a.minClicks, money, percent });
}

// ---------- the table ----------

const COLUMNS = [
  { key: 'sku', label: 'SKU' },
  { key: 'group', label: 'Group' },
  { key: 'spend', label: 'Spend', numeric: true },
  { key: 'reportedAcos', label: 'Reported ACOS', numeric: true },
  { key: 'directAcos', label: 'Direct ACOS', numeric: true },
  { key: 'haloShare', label: 'Halo share', numeric: true },
  { key: 'clicks', label: 'Clicks', numeric: true },
  { key: 'orders', label: 'Orders', numeric: true },
];

const haloShareOf = (s) => (s.total > 0 ? s.halo / s.total : null);

function sortValue(s, key) {
  if (key === 'group') return GROUPS[classify(s, state.target, state.analysis.minClicks)].label;
  if (key === 'haloShare') return haloShareOf(s);
  return s[key];
}

function visibleSkus() {
  const { skus, minClicks } = state.analysis;
  const query = state.query.trim().toLowerCase();
  const { key, descending } = state.sort;
  const direction = descending ? -1 : 1;
  return skus
    .filter((s) => state.filter === 'all' || classify(s, state.target, minClicks) === state.filter)
    .filter((s) => !query || s.sku.toLowerCase().includes(query) || s.asin.toLowerCase().includes(query))
    .map((s) => [s, sortValue(s, key)])
    .sort(([, a], [, b]) => {
      // Blank ratios always sort last, whichever way the column runs.
      if (a === null) return b === null ? 0 : 1;
      if (b === null) return -1;
      if (typeof a === 'string') return direction * a.localeCompare(b);
      return direction * (a - b);
    })
    .map(([s]) => s);
}

function renderFilters() {
  const { skus, minClicks } = state.analysis;
  const counts = groupCounts(skus, state.target, minClicks);
  const options = [['all', 'All', skus.length, null], ...Object.keys(GROUPS).map((key) => [key, GROUPS[key].label, counts[key].count, key])];
  const filters = $('filters');
  filters.replaceChildren();
  for (const [key, label, count, mark] of options) {
    const button = element('button', 'filter');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(state.filter === key));
    if (mark) button.append(element('span', `mark ${mark}`));
    button.append(label, element('span', 'count', whole(count)));
    button.addEventListener('click', () => {
      state.filter = key;
      renderTableSection();
    });
    filters.append(button);
  }
  $('group-note').textContent = state.filter === 'all'
    ? 'Sorted by spend, so the decisions that matter most come first. Click a column to sort it.'
    : GROUPS[state.filter].advice;
}

function renderHead() {
  const head = $('sku-head');
  head.replaceChildren();
  for (const column of COLUMNS) {
    const th = element('th', column.numeric ? 'num' : '');
    th.scope = 'col';
    const active = state.sort.key === column.key;
    if (active) th.setAttribute('aria-sort', state.sort.descending ? 'descending' : 'ascending');
    const button = element('button', 'sort', `${column.label}${active ? (state.sort.descending ? ' ↓' : ' ↑') : ''}`);
    button.type = 'button';
    button.addEventListener('click', () => {
      state.sort = { key: column.key, descending: active ? !state.sort.descending : column.numeric === true };
      renderTableSection();
    });
    th.append(button);
    head.append(th);
  }
}

function renderRows() {
  const rows = visibleSkus();
  const { minClicks } = state.analysis;
  const fragment = document.createDocumentFragment();
  for (const s of rows.slice(0, MAX_TABLE_ROWS)) {
    const key = classify(s, state.target, minClicks);
    const tr = element('tr');
    tr.append(element('td', 'sku-cell', s.sku));
    const groupCell = element('td');
    const group = element('span', 'group-cell');
    group.append(element('span', `mark ${key}`), GROUPS[key].label);
    groupCell.append(group);
    tr.append(groupCell,
      element('td', 'num', money(s.spend)),
      element('td', 'num', percent(s.reportedAcos)),
      element('td', 'num', s.directAcos === null ? 'None' : percent(s.directAcos)),
      element('td', 'num', haloShareOf(s) === null ? 'None' : `${Math.round(haloShareOf(s) * 100)}%`),
      element('td', 'num', whole(s.clicks)),
      element('td', 'num', whole(s.orders)));
    fragment.append(tr);
  }
  if (!rows.length) {
    const tr = element('tr');
    const td = element('td', 'empty-row', 'No SKUs match this filter.');
    td.colSpan = COLUMNS.length;
    tr.append(td);
    fragment.append(tr);
  }
  $('sku-body').replaceChildren(fragment);
  $('table-note').textContent = rows.length > MAX_TABLE_ROWS
    ? `Showing the first ${MAX_TABLE_ROWS} of ${whole(rows.length)}. The CSV has them all.`
    : `${plural(rows.length, 'SKU')} shown. A SKU needs ${whole(state.analysis.minClicks)} clicks or 3 orders to be judged.`;
}

function renderTableSection() {
  renderFilters();
  renderHead();
  renderRows();
}

// ---------- search terms ----------

function renderTerms() {
  const terms = state.analysis.searchTerms;
  $('terms-empty').hidden = Boolean(terms);
  $('terms-body').hidden = !terms;
  if (!terms) return;

  const share = terms.totals.spend > 0 ? terms.zeroSpend / terms.totals.spend : 0;
  $('terms-note').textContent = `Counted per customer search term, because that is what you can add as a negative. A single report row can't tell you this: the same term usually appears on many rows.`;
  $('term-zero').textContent = money(terms.zeroSpend);
  $('term-zero-note').textContent = `${Math.round(share * 100)}% of spend, across ${plural(terms.zeroOrderCount, 'term')}.`;
  $('term-half').textContent = whole(terms.termsForHalf);
  $('term-half-note').textContent = 'The more terms this takes, the less negatives alone will fix it.';
  $('term-proven').textContent = money(terms.provenSpend);
  $('term-proven-note').textContent = terms.minClicks > 0
    ? `${plural(terms.provenCount, 'term')} with ${whole(terms.minClicks)}+ clicks and no order. This account converts ${(terms.conversionRate * 100).toFixed(1)}% of clicks, so that is unlikely to be chance.`
    : 'This report has no orders, so no term can be called proven.';

  const kinds = $('term-kinds');
  kinds.replaceChildren();
  const largest = terms.spendByKind[0]?.spend || 1;
  for (const { kind, spend } of terms.spendByKind) {
    const row = element('div', 'kind');
    const track = element('div', 'kind-track');
    const bar = element('span', 'kind-bar');
    bar.style.width = `${(spend / largest) * 100}%`;
    track.append(bar);
    const spendShare = terms.totals.spend > 0 ? Math.round((spend / terms.totals.spend) * 100) : 0;
    row.append(element('span', 'kind-name', kind), track, element('span', 'kind-value', `${spendShare}%`));
    kinds.append(row);
  }

  const rows = $('term-rows');
  rows.replaceChildren();
  $('proven-title').textContent = terms.provenCount ? 'Terms to review first' : 'No term has enough clicks to act on yet';
  for (const term of terms.proven.slice(0, MAX_TERM_ROWS)) {
    const tr = element('tr');
    tr.append(element('td', 'sku-cell', term.term), element('td', 'num', money(term.spend)), element('td', 'num', whole(term.clicks)));
    rows.append(tr);
  }
  if (!terms.provenCount) {
    const tr = element('tr');
    const td = element('td', 'empty-row', 'Keep collecting data before adding negatives.');
    td.colSpan = 3;
    tr.append(td);
    rows.append(tr);
  }
}

// ---------- data checks ----------

const CHECK_ICONS = { pass: '✓', warn: '!', info: 'i' };

function renderChecks() {
  const list = $('checks');
  list.replaceChildren();
  const order = { warn: 0, pass: 1, info: 2 };
  const checks = [...state.analysis.checks].sort((a, b) => order[a.level] - order[b.level]);
  for (const check of checks) {
    const item = element('li', `check ${check.level}`);
    const icon = element('span', 'check-icon', CHECK_ICONS[check.level]);
    icon.setAttribute('aria-hidden', 'true');
    const body = element('div');
    body.append(element('div', 'check-title', check.title), element('div', 'check-detail', check.detail));
    item.append(icon, body);
    list.append(item);
  }
}

// ---------- page state ----------

function renderSource() {
  const a = state.analysis;
  $('source-chip').textContent = state.isDemo ? 'Demo' : 'Your data';
  $('source-text').textContent = state.isDemo
    ? 'A fictional kitchenware brand. Add your own report above to replace it.'
    : a.files.map((file) => file.name).join(', ');
  $('reset').hidden = state.isDemo;
}

function renderAll() {
  renderSource();
  renderVerdict();
  renderTarget();
  renderLegend();
  renderTableSection();
  renderTerms();
  renderChecks();
  drawChart();
}

function show(analysis, isDemo) {
  state.analysis = analysis;
  state.isDemo = isDemo;
  state.filter = 'all';
  state.query = '';
  $('sku-search').value = '';
  renderAll();
}

function loadDemo() {
  show(analyse([readReport(advertisedRows, 'demo-advertised-product.csv'), readReport(searchTermRows, 'demo-search-term.csv')]), true);
}

function setTarget(value) {
  state.target = value;
  renderTarget();
  renderTableSection();
  drawChart();
}

// ---------- reading files in a worker ----------

// A blob worker inherits this page's security policy, so the no-network rule covers it too.
function createWorker() {
  const url = (path) => new URL(path, import.meta.url).href;
  const source = `importScripts(${JSON.stringify(url('../vendor/xlsx.full.min.js'))}, ${JSON.stringify(url('../vendor/papaparse.min.js'))});
import(${JSON.stringify(url('./worker-main.js'))});`;
  const blobUrl = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  return new Worker(blobUrl);
}

let worker = null;
let workerReady = null;
let watchdog = null;

// Two ways this used to hang on "Reading your report…" forever: a worker whose script
// failed to load never sends "ready" and fires no error event (a failed import() is a
// rejected promise inside the worker), and a worker that dies mid-file was only
// listened to before it was ready. Both now time out and leave the page usable.
const READY_TIMEOUT_MS = 15000;
const STALL_TIMEOUT_MS = 60000;

function stopWatchdog() {
  clearTimeout(watchdog);
  watchdog = null;
}

function armWatchdog() {
  stopWatchdog();
  watchdog = setTimeout(() => fail('Reading this report took too long. Try a shorter date range, or save it as .csv.'), STALL_TIMEOUT_MS);
}

function fail(message) {
  stopWatchdog();
  setDropMessage(message, true);
  worker?.terminate();
  worker = null;
  workerReady = null;
}

function startWorker() {
  worker = createWorker();
  workerReady = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), READY_TIMEOUT_MS);
    worker.addEventListener('message', function onReady({ data }) {
      if (data.type === 'ready') {
        clearTimeout(timer);
        worker.removeEventListener('message', onReady);
        resolve();
      }
    });
    worker.addEventListener('error', () => { clearTimeout(timer); reject(new Error('worker')); }, { once: true });
  });
  worker.addEventListener('message', ({ data }) => {
    if (data.type === 'progress') {
      armWatchdog();
      setDropMessage(`${data.message}…`);
    }
    if (data.type === 'done') {
      stopWatchdog();
      setDropMessage(data.errors.join(' '), data.errors.length > 0);
      show(data.analysis, false);
      document.querySelector('.verdict').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (data.type === 'failed') {
      stopWatchdog();
      setDropMessage(data.errors.join(' '), true);
    }
  });
  // After "ready" as well: a worker that runs out of memory on a huge file dies here.
  worker.addEventListener('error', (event) => {
    event.preventDefault();
    fail('That file could not be read. If it is very large, download a shorter date range and try again.');
  });
}

function setDropMessage(message, isError = false) {
  const box = $('drop-error');
  box.hidden = !message;
  box.textContent = message;
  box.style.fontWeight = isError ? '600' : '400';
}

// Ad reports are a few MB. Far past that, parsing a spreadsheet can exhaust the tab's
// memory, so stop early with something the seller can act on.
const MAX_FILE_BYTES = 50 * 1024 * 1024;

async function handleFiles(fileList) {
  const files = [...fileList];
  if (!files.length) return;
  const tooBig = files.find((file) => file.size > MAX_FILE_BYTES);
  if (tooBig) {
    const mb = Math.round(tooBig.size / 1048576);
    setDropMessage(`${tooBig.name} is ${mb} MB. Amazon ad reports are usually under 10 MB, so download a shorter date range and try again.`, true);
    return;
  }
  setDropMessage('Reading your report…');
  try {
    if (!worker) startWorker();
    await workerReady;
    armWatchdog();
    worker.postMessage({ type: 'add', files });
  } catch {
    fail('This browser could not start the file reader. Try a current version of Chrome, Edge, Firefox or Safari.');
  }
}

// ---------- wiring ----------

$('file-input').addEventListener('change', (event) => {
  handleFiles(event.target.files);
  event.target.value = '';
});

const drop = $('drop');
for (const name of ['dragenter', 'dragover']) {
  window.addEventListener(name, (event) => {
    event.preventDefault();
    drop.classList.add('over');
  });
}
window.addEventListener('dragleave', (event) => {
  if (!event.relatedTarget) drop.classList.remove('over');
});
window.addEventListener('drop', (event) => {
  event.preventDefault();
  drop.classList.remove('over');
  handleFiles(event.dataTransfer.files);
});

$('target-range').addEventListener('input', (event) => {
  $('margin-input').value = '';
  setTarget(Number(event.target.value) / 100);
});
$('margin-input').addEventListener('input', (event) => {
  const margin = Number(event.target.value);
  if (margin >= 1 && margin <= 100) {
    $('target-range').value = String(Math.max(5, margin));
    setTarget(margin / 100);
  }
});
$('sku-search').addEventListener('input', (event) => {
  state.query = event.target.value;
  renderRows();
});
$('download').addEventListener('click', () => {
  const csv = skusToCsv(visibleSkus(), state.target, state.analysis.minClicks);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }));
  link.download = 'acos-reality-check.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});
$('reset').addEventListener('click', () => {
  worker?.postMessage({ type: 'reset' });
  setDropMessage('');
  loadDemo();
});

let resizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { if (state.analysis) drawChart(); }, 150);
});

if (SOURCE_URL) {
  $('source-link').href = SOURCE_URL;
  $('source-link').hidden = false;
}

loadDemo();
