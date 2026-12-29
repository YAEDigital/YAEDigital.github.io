// Connects the page to the engine. Nothing here sends data anywhere.
import { evaluate, formatRupees, formatRupeesExact, formatPercent } from './profit-engine.js';

const $ = (id) => document.getElementById(id);

// Fictional examples, one per marketplace, loaded only when the visitor asks. They are not platform rates or typical figures.
const COMMON = {
  chargeGst: true, priceIncludesGst: true, claimCredit: true, feeGstPercent: 18,
  commissionMode: 'percent', commissionBase: 'net', collectionMode: 'percent', collectionBase: 'gross',
  adSpend: 0, targetMarginPercent: 15,
};
const EXAMPLES = {
  flipkart: {
    ...COMMON, price: 1050, gstPercent: 5, commissionValue: 10, fixedFee: 20, collectionValue: 2, shippingFee: 70,
    productCost: 400, packaging: 15, inbound: 10, returnPercent: 20, resalePercent: 60, returnShipping: 80, otherReturnFees: 20,
  },
  meesho: {
    ...COMMON, price: 399, gstPercent: 5, chargeGst: false, claimCredit: false, commissionValue: 0, fixedFee: 0,
    collectionValue: 0, shippingFee: 55, productCost: 170, packaging: 10, inbound: 5,
    returnPercent: 30, resalePercent: 50, returnShipping: 55, otherReturnFees: 0,
  },
  myntra: {
    ...COMMON, price: 1260, gstPercent: 5, claimCredit: false, commissionValue: 22, fixedFee: 30,
    collectionMode: 'amount', collectionValue: 0, shippingFee: 90,
    productCost: 520, packaging: 20, inbound: 15, returnPercent: 40, resalePercent: 50, returnShipping: 110, otherReturnFees: 40,
  },
};
const TEXT_FIELDS = ['price', 'gstPercent', 'commissionValue', 'fixedFee', 'collectionValue', 'shippingFee', 'productCost', 'packaging',
  'inbound', 'returnPercent', 'resalePercent', 'returnShipping', 'otherReturnFees', 'adSpend', 'targetMarginPercent', 'feeGstPercent'];
const SELECTS = ['commissionMode', 'commissionBase', 'collectionMode', 'collectionBase'];
const CHECKS = ['chargeGst', 'priceIncludesGst', 'claimCredit'];

const state = { market: 'flipkart', touched: false };

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function readForm() {
  const raw = {};
  for (const id of [...TEXT_FIELDS, ...SELECTS]) raw[id] = $(id).value;
  for (const id of CHECKS) raw[id] = $(id).checked;
  return raw;
}

function fill(example) {
  for (const id of TEXT_FIELDS) $(id).value = example[id];
  for (const id of SELECTS) $(id).value = example[id];
  for (const id of CHECKS) $(id).checked = example[id];
  syncUnits();
}

// A rupee charge has no price base to pick.
function syncUnits() {
  $('commissionBase').hidden = $('commissionMode').value === 'amount';
  $('collectionBase').hidden = $('collectionMode').value === 'amount';
  $('priceIncludesGst').disabled = !$('chargeGst').checked;
  $('gstPercent').disabled = !$('chargeGst').checked;
}

function setNumber(id, content, isNegative = false) {
  const node = $(id);
  node.textContent = content;
  node.classList.toggle('negative', isNegative);
}

const ceilRupees = (value) => (value === null ? 'Not possible' : formatRupees(Math.ceil(value)));

function renderBreakdown(r) {
  const l = r.lines;
  const rows = [
    ['Customer pays', l.gross, 'total'],
    ['GST on the sale', -l.gstAmount],
    ['Commission', -l.commission],
    ['Fixed or closing fee', -l.fixedFee],
    ['Collection or payment fee', -l.collection],
    ['Shipping or logistics fee', -l.shipping],
    ['GST on the marketplace charges', -l.feeGst],
    ['Product cost, packaging, inbound', -l.ownCosts],
    ['Profit per delivered order', l.deliveredProfit, 'total'],
  ];
  const fragment = document.createDocumentFragment();
  for (const [label, value, kind] of rows) {
    const tr = element('tr', kind === 'total' ? 'total' : '');
    tr.append(element('td', '', label));
    const cell = element('td', 'num', formatRupeesExact(value));
    if (kind === 'total' && value < 0) cell.classList.add('loss');
    tr.append(cell);
    fragment.append(tr);
  }
  $('breakdown-body').replaceChildren(fragment);
}

function render() {
  const r = evaluate(readForm());
  const i = r.inputs;
  const title = $('headline-title');
  if (!r.hasPrice) {
    title.textContent = 'Enter a price to see your numbers.';
    for (const id of ['profit-sold', 'profit-delivered', 'margin', 'break-even-price', 'target-price', 'break-even-ad', 'profit-after', 'return-loss']) setNumber(id, 'None');
    for (const id of ['profit-sold-note', 'margin-note', 'break-even-note', 'target-note', 'ad-note']) $(id).textContent = '';
    $('live-profit').textContent = 'None';
    $('live-margin').textContent = 'None';
    renderBreakdown(r);
    return;
  }
  const sold = r.profitSold;
  title.textContent = sold >= 0
    ? `Each order you sell leaves you ${formatRupeesExact(sold)}, after returns.`
    : `Each order you sell loses you ${formatRupeesExact(Math.abs(sold))}, after returns.`;
  setNumber('profit-sold', formatRupees(sold), sold < 0);
  $('profit-sold-note').textContent = `With ${(i.returnRate * 100).toFixed(1)}% of orders coming back.`;
  setNumber('profit-delivered', formatRupees(r.deliveredProfit), r.deliveredProfit < 0);
  $('margin-note').textContent = r.deliveredMargin === null ? '' : `${formatPercent(r.deliveredMargin)} of price without GST, before returns.`;
  setNumber('margin', formatPercent(r.margin), (r.margin ?? 0) < 0);
  setNumber('break-even-price', ceilRupees(r.breakEvenPrice));
  $('break-even-note').textContent = r.breakEvenPrice === null ? 'Returns and charges take more than any price adds.' : 'Zero profit per order sold, with your charges as typed.';
  setNumber('target-price', ceilRupees(r.targetPrice));
  $('target-note').textContent = `For ${(i.targetMargin * 100).toFixed(0)}% margin before ads`;
  setNumber('break-even-ad', r.breakEvenAd === null ? 'None' : formatRupeesExact(r.breakEvenAd));
  setNumber('profit-after', formatRupeesExact(r.profitAfterAds), r.profitAfterAds < 0);
  $('ad-note').textContent = `At ${formatRupeesExact(i.adSpend)} ad spend per order`;
  setNumber('return-loss', formatRupeesExact(r.returnLoss));
  $('live-profit').textContent = formatRupees(sold);
  $('live-margin').textContent = formatPercent(r.margin);
  renderBreakdown(r);
}

function showMarket(market) {
  state.market = market;
  for (const button of document.querySelectorAll('[data-market]')) button.setAttribute('aria-pressed', String(button.dataset.market === market));
  for (const key of Object.keys(EXAMPLES)) $(`hint-${key}`).hidden = key !== market;
}

for (const button of document.querySelectorAll('[data-market]')) {
  button.addEventListener('click', () => showMarket(button.dataset.market));
}
$('load-example').addEventListener('click', () => {
  fill(EXAMPLES[state.market]);
  state.touched = true;
  $('example-note').hidden = true;
  render();
});

$('inputs').addEventListener('input', () => {
  state.touched = true;
  $('example-note').hidden = true;
  syncUnits();
  render();
});
$('inputs').addEventListener('submit', (event) => event.preventDefault());

// The page starts empty. Only the GST settings start ticked, and they are not rates.
$('chargeGst').checked = true;
$('priceIncludesGst').checked = true;
$('claimCredit').checked = true;
syncUnits();
render();
