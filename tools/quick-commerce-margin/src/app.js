// Quick-Commerce Margin Calculator: the page. Reads the form, calls the engine, shows the result.
// No network, no storage. All maths lives in qc-engine.js.
import { compute, parseNum, fmtInr, fmtPct } from './qc-engine.js';

const $ = (id) => document.getElementById(id);
const form = $('qc-form');

const NUMBER_FIELDS = ['price', 'mrp', 'gst', 'cost', 'packaging', 'inbound', 'commission', 'fixedFee', 'tradePrice',
  'platMargin', 'discount', 'adsPct', 'writeoff', 'shortfall', 'penalty', 'payDays', 'costOfMoney', 'oneTimeFee',
  'plannedUnits', 'feeGstRate'];
const COLOURS = { platform: '#2f5bff', ads: '#d4470d', own: '#5b6475', writeoff: '#9a5b00', penalty: '#7a3ea1', cost: '#0b7285', keep: '#17734f' };

function readInputs() {
  const inp = {
    model: form.querySelector('input[name="model"]:checked').value,
    bsMode: $('bsMode').value,
    commBase: $('commBase').value,
    adsBase: $('adsBase').value,
    discountUnit: $('discountUnit').value,
    priceInclGst: $('priceInclGst').value === 'yes',
    tradeInclGst: $('tradeInclGst').value === 'yes',
    feeGstClaim: $('feeGstClaim').value === 'yes'
  };
  for (const id of NUMBER_FIELDS) inp[id] = parseNum($(id).value);
  return inp;
}

// Show only the fields that belong to the chosen model and settings.
function syncVisibility(inp) {
  $('grp-mp').hidden = inp.model !== 'mp';
  $('grp-bs').hidden = inp.model !== 'bs';
  for (const el of document.querySelectorAll('[data-bsmode]')) el.hidden = el.dataset.bsmode !== inp.bsMode;
  $('feeGstRate-wrap').hidden = inp.feeGstClaim;
  $('mrp-opt').textContent = inp.model === 'mp' && inp.commBase === 'mrp' ? 'required' : 'optional';
}

function setText(id, text) { $(id).textContent = text; }

function render() {
  const inp = readInputs();
  syncVisibility(inp);
  const touched = NUMBER_FIELDS.some((id) => $(id).value.trim() !== '');
  const res = compute(inp);

  for (const id of NUMBER_FIELDS) $(id).removeAttribute('aria-invalid');
  for (const id of NUMBER_FIELDS) if (Number.isNaN(inp[id])) $(id).setAttribute('aria-invalid', 'true');

  const errs = $('res-errors');
  errs.textContent = '';
  if (!res.ok) {
    $('res-body').hidden = true;
    $('res-empty').hidden = false;
    if (touched) {
      setText('res-empty-text', 'Not enough to work out a result yet:');
      for (const e of res.errors) { const li = document.createElement('li'); li.textContent = e; errs.appendChild(li); }
    } else {
      setText('res-empty-text', 'Type your terms on the left. The result appears once the required fields are filled in.');
    }
    return;
  }

  $('res-empty').hidden = true;
  $('res-body').hidden = false;
  const platform = $('platform').value;
  const loss = res.keep < 0;
  const model = res.model === 'mp' ? 'listing with commission' : 'selling to the platform at a trade price';
  setText('res-sentence', loss
    ? `On ${platform}, ${model}, you lose ${fmtInr(-res.keep)} on every unit with these terms.`
    : `On ${platform}, ${model}, you keep ${fmtInr(res.keep)} on every unit with these terms.`);
  const keep = $('r-keep');
  keep.textContent = fmtInr(res.keep);
  keep.className = 'qc-big ' + (loss ? 'neg' : 'pos');
  setText('r-keep-note', `Payout ${fmtInr(res.payout)} less all your costs. Net selling price ${fmtInr(res.netPrice)}.`);
  const mg = $('r-margin');
  mg.textContent = fmtPct(res.marginPct);
  mg.className = 'qc-big ' + (loss ? 'neg' : 'pos');

  setText('r-be-label', res.breakEvenLabel);
  setText('r-be', res.breakEven === null ? 'None' : fmtInr(res.breakEven));
  setText('r-be-note', res.breakEvenNote);
  setText('r-bea', res.breakEvenAds === null ? 'None' : fmtPct(res.breakEvenAds, 2));
  setText('r-bea-note', res.breakEvenAds === null ? res.breakEvenAdsNote : 'The ad % at which you keep nothing, on the base you picked.');
  setText('r-wait', fmtInr(res.waiting));
  setText('r-onetime', fmtInr(res.oneTime));
  setText('r-total', res.totalKeep === null ? '' : `Over ${res.plannedUnits.toLocaleString('en-IN')} planned units you keep ${fmtInr(res.totalKeep)} in all.`);

  const bar = $('r-bar'), legend = $('r-legend');
  bar.textContent = '';
  legend.textContent = '';
  for (const p of res.bar) {
    if (p.share > 0) {
      const s = document.createElement('span');
      s.style.width = p.share.toFixed(3) + '%';
      s.style.background = COLOURS[p.key];
      bar.appendChild(s);
    }
    const li = document.createElement('li');
    const sw = document.createElement('span'); sw.className = 'sw'; sw.style.background = COLOURS[p.key];
    const name = document.createElement('span'); name.textContent = p.label;
    const v = document.createElement('span'); v.className = 'v'; v.textContent = `${fmtInr(p.value)} (${fmtPct(res.netPrice > 0 ? p.value / res.netPrice * 100 : NaN)})`;
    li.append(sw, name, v);
    legend.appendChild(li);
  }
  bar.setAttribute('aria-label', 'Where the money goes: ' + res.bar.filter((p) => p.value > 0).map((p) => `${p.label} ${fmtInr(p.value)}`).join(', '));

  const warn = $('r-warnings');
  warn.textContent = '';
  for (const w of res.warnings) { const li = document.createElement('li'); li.textContent = w; warn.appendChild(li); }
  setText('r-zero', res.zeroed.length ? 'Left blank, counted as zero: ' + res.zeroed.join(', ') + '.' : '');
}

form.addEventListener('input', render);
form.addEventListener('change', render);
form.addEventListener('submit', (e) => e.preventDefault());
$('platform').addEventListener('change', render);
$('clear-all').addEventListener('click', () => { form.reset(); render(); });
render();
