// Connects the page to the engine. File text only ever reaches the page through textContent.
import { FileError, evaluate, productsToCsv, readProducts, summariseCatalogue, waterfall } from './engine.js';
import { renderWaterfall } from './chart.js';
import { exampleRows } from '../demo/demo-data.js';

/* global Papa */
const $ = (id) => document.getElementById(id);

// A fictional example, only loaded when the visitor asks for it. The page itself starts empty.
const EXAMPLE = {
  price: 1299, gstPercent: 18, referralPercent: 9, referralAmount: 0, closingFee: 15, fulfilmentFee: 65, storageFee: 3,
  productCost: 430, otherCost: 35, returnPercent: 8, resalePercent: 70, returnCost: 60,
  conversionPercent: 5, plannedAcosPercent: 25, targetMarginPercent: 20, feeGstPercent: 18,
};

const state = {
  referralMode: 'percent',
  catalogueRows: null,
  catalogueName: '',
  isExample: false,
  products: [],
  sort: { key: 'contribution', descending: false },
};

// ---------- formatting ----------

const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const rupeesExact = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const whole = new Intl.NumberFormat('en-IN');
const money = (value) => (value === null ? 'None' : rupees.format(value));
const exact = (value) => (value === null ? 'None' : rupeesExact.format(value));
const percent = (value) => (value === null ? 'None' : `${(value * 100).toFixed(1)}%`);
const plural = (count, word) => `${whole.format(count)} ${word}${count === 1 ? '' : 's'}`;

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

// ---------- reading the form ----------

const NUMBER_FIELDS = Object.keys(EXAMPLE);

function settings() {
  return {
    referralBase: document.querySelector('input[name="referralBase"]:checked').value,
    claimCredit: $('claimCredit').checked,
    feeGstPercent: $('feeGstPercent').value,
    adBasis: $('adExclusive').checked ? 'exclusive' : 'inclusive',
  };
}

function readForm() {
  const raw = { ...settings(), referralMode: state.referralMode };
  for (const field of NUMBER_FIELDS) raw[field] = $(field).value;
  return raw;
}

// ---------- one product ----------

function setNumber(id, content, isNegative = false) {
  const node = $(id);
  node.textContent = content;
  node.classList.toggle('negative', isNegative);
}

function renderHeadline(r) {
  const title = $('headline-title');
  const beNote = $('break-even-note');
  if (!r.hasPrice) {
    title.textContent = 'Enter a price to see your numbers.';
    setNumber('break-even', 'None');
    setNumber('contribution', 'None');
    beNote.textContent = '';
    $('margin-note').textContent = '';
    return;
  }
  if (!r.profitable) {
    title.textContent = `This product loses ${exact(Math.abs(r.contribution))} per unit before any ad spend.`;
    setNumber('break-even', 'None', true);
    beNote.textContent = 'No ACOS can break even until the margin is fixed.';
  } else {
    title.textContent = `You can spend up to ${exact(r.breakEvenAcos * r.adSaleValue)} on ads per order before losing money.`;
    setNumber('break-even', percent(r.breakEvenAcos));
    beNote.textContent = `Against the ${exact(r.adSaleValue)} your ad report counts per order.`;
  }
  setNumber('contribution', money(r.contribution), r.contribution <= 0);
  $('margin-note').textContent = r.margin === null ? 'Every unit comes back at this return rate.' : `${percent(r.margin)} margin on kept revenue, before ads.`;
}

function renderStats(r) {
  setNumber('roas', r.breakEvenRoas === null ? 'None' : r.breakEvenRoas.toFixed(2));
  setNumber('max-cpc', exact(r.maxCpc));
  $('max-cpc-note').textContent = r.inputs.conversionRate > 0
    ? `At ${(r.inputs.conversionRate * 100).toFixed(1)}% conversion` : 'Enter a conversion rate';
  setNumber('min-price', r.minimumPrice === null ? 'Not possible' : money(Math.ceil(r.minimumPrice)));
  setNumber('target-price', r.targetPrice === null ? 'Not possible' : money(Math.ceil(r.targetPrice)));
  $('target-price-note').textContent = `For ${(r.inputs.targetMargin * 100).toFixed(0)}% margin before ads`;
  setNumber('ad-spend', r.hasPrice ? exact(r.adCost) : 'None');
  $('ad-spend-note').textContent = `At ${(r.inputs.plannedAcos * 100).toFixed(1)}% planned ACOS`;
  setNumber('profit-after', r.hasPrice ? exact(r.profitAfterAds) : 'None', r.profitAfterAds < 0);
  $('live-acos').textContent = r.profitable ? percent(r.breakEvenAcos) : 'None';
  $('live-contribution').textContent = r.hasPrice ? money(r.contribution) : 'None';
}

function renderGst(r) {
  $('gst-net-value').textContent = r.hasPrice ? percent(r.acosOnNet) : 'None';
  $('gst-inclusive-value').textContent = r.hasPrice ? percent(r.acosOnInclusive) : 'None';
  const exclusive = r.inputs.adBasis === 'exclusive';
  $('gst-net').classList.toggle('active', exclusive);
  $('gst-inclusive').classList.toggle('active', !exclusive);
  $('gst-sentence').textContent = !r.hasPrice ? '' : exclusive
    ? `Your ad report counts this order as ${exact(r.lines.netPrice)}, not the ${exact(r.inputs.price)} the customer pays. Many Indian ad reports exclude GST, so check yours. Compare your report's ACOS with the highlighted figure.`
    : `You've said your ad report counts the ${exact(r.inputs.price)} the customer pays. Compare its ACOS with the highlighted figure.`;
}

let lastResult = null;

function drawChart() {
  if (!lastResult) return;
  renderWaterfall($('chart'), $('tooltip'), waterfall(lastResult), { money: exact, price: lastResult.inputs.price });
}

function renderProduct() {
  lastResult = evaluate(readForm());
  renderHeadline(lastResult);
  renderStats(lastResult);
  renderGst(lastResult);
  drawChart();
}

// ---------- catalogue ----------

const COLUMNS = [
  { key: 'sku', label: 'SKU', value: (p) => p.sku },
  { key: 'price', label: 'Price', numeric: true, value: (p) => p.result.inputs.price, show: money },
  { key: 'units', label: 'Units per month', numeric: true, value: (p) => p.units, show: (v) => whole.format(v) },
  { key: 'contribution', label: 'Contribution', numeric: true, value: (p) => p.result.contribution, show: exact },
  { key: 'margin', label: 'Margin', numeric: true, value: (p) => p.result.margin, show: percent },
  { key: 'breakEvenAcos', label: 'Break-even ACOS', numeric: true, value: (p) => (p.result.profitable ? p.result.breakEvenAcos : null), show: percent },
  { key: 'minimumPrice', label: 'Minimum price', numeric: true, value: (p) => p.result.minimumPrice, show: (v) => (v === null ? 'Not possible' : money(Math.ceil(v))) },
];

function sortedProducts() {
  const column = COLUMNS.find((c) => c.key === state.sort.key);
  const direction = state.sort.descending ? -1 : 1;
  return [...state.products].sort((a, b) => {
    const x = column.value(a);
    const y = column.value(b);
    if (x === null) return y === null ? 0 : 1;
    if (y === null) return -1;
    return typeof x === 'string' ? direction * x.localeCompare(y) : direction * (x - y);
  });
}

function renderCatalogueTable() {
  const head = $('table-head');
  head.replaceChildren();
  for (const column of COLUMNS) {
    const th = element('th', column.numeric ? 'num' : '');
    th.scope = 'col';
    const active = state.sort.key === column.key;
    if (active) th.setAttribute('aria-sort', state.sort.descending ? 'descending' : 'ascending');
    const button = element('button', 'sort', `${column.label}${active ? (state.sort.descending ? ' ↓' : ' ↑') : ''}`);
    button.type = 'button';
    button.addEventListener('click', () => {
      state.sort = { key: column.key, descending: active ? !state.sort.descending : false };
      renderCatalogueTable();
    });
    th.append(button);
    head.append(th);
  }
  const fragment = document.createDocumentFragment();
  for (const product of sortedProducts()) {
    const tr = element('tr');
    for (const column of COLUMNS) {
      const value = column.value(product);
      const cell = element('td', column.numeric ? 'num' : 'sku-cell', column.show ? column.show(value) : value);
      if (column.key === 'contribution' && value <= 0) cell.classList.add('loss');
      tr.append(cell);
    }
    fragment.append(tr);
  }
  $('table-body').replaceChildren(fragment);
}

function renderCatalogue(skipped = 0) {
  if (!state.catalogueRows) {
    state.products = [];
    $('catalogue-chip').hidden = true;
    $('catalogue-source').textContent = 'Add your CSV to see every product, or try the fictional example.';
    $('reset').hidden = true;
    $('load-catalogue-example').hidden = false;
    setNumber('losing', 'None');
    $('losing-note').textContent = '';
    setNumber('catalogue-contribution', 'None');
    $('catalogue-contribution-note').textContent = '';
    setNumber('tacos', 'None');
    renderCatalogueTable();
    return;
  }
  const { products } = readProducts(state.catalogueRows, state.catalogueName, settings());
  state.products = products;
  const s = summariseCatalogue(products);
  $('catalogue-chip').hidden = false;
  $('catalogue-chip').textContent = state.isExample ? 'Example' : 'Your data';
  $('load-catalogue-example').hidden = true;
  $('catalogue-source').textContent = state.isExample ? 'Fictional kitchenware products.' : `${state.catalogueName}: ${plural(s.count, 'product')}.`;
  $('reset').hidden = false;
  setNumber('losing', `${whole.format(s.losing)} of ${whole.format(s.count)}`, s.losing > 0);
  $('losing-note').textContent = s.hasUnits && s.losing ? `${plural(s.losingUnits, 'unit')} a month.` : '';
  setNumber('catalogue-contribution', s.hasUnits ? money(s.contribution) : 'Add units', s.contribution < 0);
  $('catalogue-contribution-note').textContent = s.hasUnits ? 'Before ads, across these products.' : 'Your file has no units per month, so each product counts once.';
  setNumber('tacos', s.breakEvenTacos === null ? 'None' : percent(s.breakEvenTacos), (s.breakEvenTacos ?? 0) < 0);
  if (skipped) setMessage(`${plural(skipped, 'row')} skipped because a SKU or price was missing.`);
  renderCatalogueTable();
}

function setMessage(message) {
  const box = $('file-message');
  box.hidden = !message;
  box.textContent = message;
}

async function handleFile(file) {
  if (!file) return;
  setMessage('');
  if (/\.xls[xmb]?$/i.test(file.name)) {
    setMessage(`${file.name} is an Excel file. In Excel, use Save As, choose CSV, then add that file.`);
    return;
  }
  try {
    const content = (await file.text()).replace(/^﻿/, '');
    const rows = Papa.parse(content, { skipEmptyLines: true }).data;
    const { skipped } = readProducts(rows, file.name, settings());
    state.catalogueRows = rows;
    state.catalogueName = file.name;
    state.isExample = false;
    state.sort = { key: 'contribution', descending: false };
    renderCatalogue(skipped);
  } catch (error) {
    setMessage(error instanceof FileError ? error.message : `${file.name} could not be read. Save it again as CSV and try once more.`);
  }
}

// ---------- wiring ----------

function setReferralMode(mode) {
  state.referralMode = mode;
  $('mode-percent').setAttribute('aria-pressed', String(mode === 'percent'));
  $('mode-amount').setAttribute('aria-pressed', String(mode === 'amount'));
  $('referral-percent-field').hidden = mode !== 'percent';
  $('referral-amount-field').hidden = mode !== 'amount';
  renderProduct();
}

function hideExampleNote() {
  $('example-note').hidden = true;
}

function loadExample() {
  for (const field of NUMBER_FIELDS) $(field).value = EXAMPLE[field];
  $('adExclusive').checked = true;
  $('claimCredit').checked = true;
  $('base-inclusive').checked = true;
  setReferralMode('percent');
  hideExampleNote();
}

$('adExclusive').checked = true;
$('claimCredit').checked = true;
$('base-inclusive').checked = true;

$('inputs').addEventListener('input', (event) => {
  hideExampleNote();
  renderProduct();
  if (event.target.id === 'adExclusive' || event.target.id === 'claimCredit' || event.target.id === 'feeGstPercent' || event.target.name === 'referralBase') {
    renderCatalogue();
  }
});
$('inputs').addEventListener('submit', (event) => event.preventDefault());
$('mode-percent').addEventListener('click', () => { hideExampleNote(); setReferralMode('percent'); });
$('mode-amount').addEventListener('click', () => { hideExampleNote(); setReferralMode('amount'); });
$('file-input').addEventListener('change', (event) => {
  handleFile(event.target.files[0]);
  event.target.value = '';
});

const catalogue = $('catalogue');
catalogue.addEventListener('dragover', (event) => event.preventDefault());
catalogue.addEventListener('drop', (event) => {
  event.preventDefault();
  handleFile(event.dataTransfer.files[0]);
});
window.addEventListener('dragover', (event) => event.preventDefault());
window.addEventListener('drop', (event) => event.preventDefault());

$('load-catalogue-example').addEventListener('click', () => {
  state.catalogueRows = exampleRows;
  state.catalogueName = 'example-products.csv';
  state.isExample = true;
  setMessage('');
  renderCatalogue();
});
$('reset').addEventListener('click', () => {
  state.catalogueRows = null;
  state.catalogueName = '';
  state.isExample = false;
  setMessage('');
  renderCatalogue();
});
$('load-example').addEventListener('click', loadExample);
$('download').addEventListener('click', () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([`﻿${productsToCsv(sortedProducts())}`], { type: 'text/csv;charset=utf-8' }));
  link.download = 'margin-reality-check.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});

let resizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(drawChart, 150);
});

renderProduct();
renderCatalogue();
