// Connects the page to the budget engine. Nothing is sent or saved: all figures are worked out in this page.
import { formatNumber, formatPercent, formatRupees, formatRupeesExact } from './margin-engine.js';
import { plan } from './budget-engine.js';

const $ = (id) => document.getElementById(id);

// A fictional example, only loaded when the visitor asks for it. The page itself starts empty.
const EXAMPLE = {
  goal: 500000, adSharePercent: 40, price: 1180, gstPercent: 18, cpc: 30, conversionPercent: 10, plannedAcosPercent: 25,
  referralPercent: 15, closingFee: 25, fulfilmentFee: 60, storageFee: 0, productCost: 350, otherCost: 0,
  returnPercent: 0, resalePercent: 0, returnCost: 0, feeGstPercent: 18, typedAcosPercent: '',
};
const NUMBER_FIELDS = Object.keys(EXAMPLE);
const state = { goalMode: 'rupees', beMode: 'costs' };

const money = (v) => (v === null || v === undefined ? 'None' : formatRupees(v));
const exact = (v) => (v === null || v === undefined ? 'None' : formatRupeesExact(v));
const percent = (v) => (v === null || v === undefined ? 'None' : formatPercent(v, 1));
const whole = (v) => (v === null || v === undefined ? 'None' : formatNumber(Math.round(v)));

function readForm() {
  const raw = {
    goalMode: state.goalMode,
    beMode: state.beMode,
    gstApplies: $('gstApplies').checked,
    adBasis: $('adExclusive').checked ? 'exclusive' : 'inclusive',
    claimCredit: $('claimCredit').checked,
    referralBase: document.querySelector('input[name="referralBase"]:checked').value,
  };
  for (const field of NUMBER_FIELDS) raw[field] = $(field).value;
  return raw;
}

function set(id, text, negative = false) {
  const node = $(id);
  node.textContent = text;
  node.classList.toggle('negative', negative);
}

const STATUS_WORDS = { safe: 'Safe', tight: 'Tight', losing: 'Losing' };

function showVerdict(boxId, statusId, noteId, status, note) {
  const box = $(boxId);
  box.hidden = !status;
  for (const name of Object.keys(STATUS_WORDS)) box.classList.toggle(name, status === name);
  if (status) {
    $(statusId).textContent = STATUS_WORDS[status];
    $(noteId).textContent = note;
  }
}

function fillList(id, items, className) {
  const list = $(id);
  list.hidden = !items.length;
  list.replaceChildren(...items.map((item) => {
    const li = document.createElement('li');
    li.textContent = typeof item === 'string' ? item : item.text;
    if (className || item.level) li.className = className || item.level;
    return li;
  }));
}

function blankResults(title) {
  $('headline-title').textContent = title;
  for (const id of ['clicks', 'spend', 'orders', 'ad-sales', 'break-even', 'roas', 'max-cpc', 'spend-acos', 'profit', 'profit-planned', 'report-price']) set(id, 'None');
  for (const id of ['clicks-note', 'spend-note', 'orders-note', 'ad-sales-note', 'break-even-note', 'max-cpc-note', 'spend-acos-note', 'report-price-note']) $(id).textContent = '';
  $('live-spend').textContent = 'None';
  $('live-clicks').textContent = 'None';
  showVerdict('verdict-planned', 'planned-status', 'planned-note', null);
  showVerdict('verdict-implied', 'implied-status', 'implied-note', null);
  fillList('warnings', []);
}

function render() {
  const r = plan(readForm());
  const units = state.goalMode === 'units';
  const exclusive = $('adExclusive').checked && $('gstApplies').checked;

  // Labels that depend on the settings.
  $('goal-label').textContent = units ? 'Monthly goal in units' : 'Monthly sales goal';
  $('goal-unit').textContent = units ? 'units' : '₹';
  $('goal-hint').textContent = units ? 'Units are turned into rupees at the price on your ad report.'
    : `Count the goal the way your ad report counts sales: ${exclusive ? 'without' : 'with'} GST.`;
  $('price-label').textContent = $('gstApplies').checked ? 'Price the customer pays (with GST)' : 'Price (no GST in it)';
  $('gstPercent').disabled = !$('gstApplies').checked;
  $('mode-rupees').setAttribute('aria-pressed', String(!units));
  $('mode-units').setAttribute('aria-pressed', String(units));
  $('be-costs').setAttribute('aria-pressed', String(state.beMode === 'costs'));
  $('be-typed').setAttribute('aria-pressed', String(state.beMode === 'typed'));
  $('cost-fields').hidden = state.beMode !== 'costs';
  $('typed-fields').hidden = state.beMode !== 'typed';

  fillList('problems', []);
  if (r.empty) {
    blankResults('Enter your goal, price, CPC and conversion rate to see your plan.');
    return;
  }
  if (!r.ok) {
    blankResults('A few numbers are missing.');
    fillList('problems', r.problems);
    if (r.reportPrice) set('report-price', exact(r.reportPrice));
    return;
  }

  $('headline-title').textContent = `To sell ${money(r.goalSales)} in all, with ${percent(r.adSales / r.goalSales)} from ads, plan about ${money(r.spendFromCpc)} of ad spend.`;
  set('clicks', whole(r.clicks));
  $('clicks-note').textContent = `For about ${whole(r.orders)} orders at ${percent(r.conversion)} conversion`;
  set('spend', money(r.spendFromCpc));
  $('spend-note').textContent = `${whole(r.clicks)} clicks at ${exact(r.cpc)} a click`;
  $('live-spend').textContent = money(r.spendFromCpc);
  $('live-clicks').textContent = whole(r.clicks);

  showVerdict('verdict-planned', 'planned-status', 'planned-note', r.hasPlanned ? r.plannedStatus : null,
    r.hasPlanned ? `${percent(r.planned)} planned against ${percent(r.breakEvenAcos)} break-even` : '');
  showVerdict('verdict-implied', 'implied-status', 'implied-note', r.impliedStatus,
    `${percent(r.impliedAcos)} implied by your CPC against ${percent(r.breakEvenAcos)} break-even`);
  fillList('warnings', r.warnings);

  set('orders', whole(r.orders));
  $('orders-note').textContent = 'Orders from ads only';
  set('ad-sales', money(r.adSales));
  $('ad-sales-note').textContent = `${percent(r.adSales / r.goalSales)} of ${money(r.goalSales)}`;
  set('break-even', percent(r.breakEvenAcos), !(r.breakEvenAcos > 0));
  $('break-even-note').textContent = r.typed ? 'As you typed it' : `Contribution ${exact(r.contribution)} per unit`;
  set('roas', r.breakEvenRoas === null ? 'None' : r.breakEvenRoas.toFixed(2));
  set('max-cpc', exact(r.maxCpc));
  $('max-cpc-note').textContent = r.maxCpc !== null && r.cpc > r.maxCpc ? 'Your CPC is higher' : 'Highest CPC that still breaks even';
  set('spend-acos', r.hasPlanned ? money(r.spendFromAcos) : 'None');
  $('spend-acos-note').textContent = r.hasPlanned ? `Ad sales x ${percent(r.planned)}` : 'Enter a planned ACOS';
  set('profit', money(r.profitAfterAds), r.profitAfterAds < 0);
  set('profit-planned', r.hasPlanned ? money(r.profitAtPlanned) : 'None', r.hasPlanned && r.profitAtPlanned < 0);
  set('report-price', exact(r.reportPrice));
  $('report-price-note').textContent = exclusive ? 'Price without GST' : 'Price with GST';
}

// ---------- wiring ----------

function hideExampleNote() {
  $('example-note').hidden = true;
}

function loadExample() {
  for (const field of NUMBER_FIELDS) $(field).value = EXAMPLE[field];
  state.goalMode = 'rupees';
  state.beMode = 'costs';
  hideExampleNote();
  render();
}

$('gstApplies').checked = true;
$('adExclusive').checked = true;
$('claimCredit').checked = true;
$('base-inclusive').checked = true;

$('inputs').addEventListener('input', () => { hideExampleNote(); render(); });
$('inputs').addEventListener('submit', (event) => event.preventDefault());
$('mode-rupees').addEventListener('click', () => { state.goalMode = 'rupees'; render(); });
$('mode-units').addEventListener('click', () => { state.goalMode = 'units'; render(); });
$('be-costs').addEventListener('click', () => { state.beMode = 'costs'; render(); });
$('be-typed').addEventListener('click', () => { state.beMode = 'typed'; render(); });
$('load-example').addEventListener('click', loadExample);

render();
