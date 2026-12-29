// Quick-Commerce Margin Calculator: pure maths. No DOM, no network, no stored rates.
// Every rate and term comes from the seller. Planning figures, not tax advice.
// Works in the browser (ES module) and in Node (for the tests).

// Parse what the seller typed. '' -> null (blank). Strips rupee signs, commas and spaces.
// Anything that is not a plain number -> NaN.
export function parseNum(text) {
  if (text === null || text === undefined) return null;
  const t = String(text).replace(/[₹,\s]/g, '');
  if (t === '') return null;
  if (!/^-?\d*\.?\d+$|^-?\d+\.$/.test(t)) return NaN;
  return Number(t);
}

// Indian digit grouping: 1,23,456.50. Shows a real minus sign for losses.
export function fmtNum(n, decimals = 2) {
  if (!Number.isFinite(n)) return '-';
  const fixed = Math.abs(n).toFixed(decimals);
  const neg = n < 0 && Number(fixed) !== 0;
  const [int, dec] = fixed.split('.');
  let grouped;
  if (int.length <= 3) grouped = int;
  else grouped = int.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + int.slice(-3);
  return (neg ? '−' : '') + grouped + (dec ? '.' + dec : '');
}
export function fmtInr(n, decimals = 2) {
  const s = fmtNum(n, decimals);
  return s.startsWith('−') ? '−₹' + s.slice(1) : '₹' + s;
}
export function fmtPct(n, decimals = 1) {
  if (!Number.isFinite(n)) return '-';
  return fmtNum(n, decimals) + '%';
}

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const unique = (a) => Array.from(new Set(a));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Optional fields. A blank one is counted as zero, and the page lists which ones.
const OPTIONAL_ZERO = [
  ['packaging', 'packaging per unit'],
  ['inbound', 'freight to the dark store or warehouse'],
  ['adsPct', 'ad or visibility spend %'],
  ['writeoff', 'damage and expiry write-off %'],
  ['shortfall', 'fill-rate shortfall %'],
  ['penalty', 'penalty % on the short value'],
  ['payDays', 'payment days'],
  ['costOfMoney', 'annual cost of money %'],
  ['oneTimeFee', 'one-time fee']
];

// inp: numbers (or null when blank) plus the seller's choices. See the page for what each field means.
export function compute(inp) {
  const errors = [];
  const warnings = [];
  const mp = inp.model !== 'bs';
  const tradeMode = !mp && inp.bsMode !== 'margin';

  // 1. Required fields
  const need = (key, label) => {
    const v = inp[key];
    if (v === null || v === undefined) { errors.push(`Enter ${label}.`); return false; }
    if (Number.isNaN(v)) { errors.push(`${cap(label)} is not a number.`); return false; }
    return true;
  };
  const gstOk = need('gst', 'the GST rate on the product (type 0 if none)');
  const priceOk = need('price', 'your selling price to the customer');
  const costOk = need('cost', 'your product cost per unit');
  let termOk;
  if (mp) termOk = need('commission', 'the commission % from your agreement (type 0 if none)');
  else if (tradeMode) termOk = need('tradePrice', 'the trade price per unit from your agreement');
  else termOk = need('platMargin', 'the platform margin % from your agreement');
  if (mp && inp.commBase === 'mrp') need('mrp', 'the MRP (you chose commission on MRP)');
  if (!inp.feeGstClaim) need('feeGstRate', 'the GST rate on the platform’s fees (you said you do not claim it back)');

  // 2. Optional fields: blank = 0, but a typo is an error
  const zeroed = [];
  const val = {};
  const optional = OPTIONAL_ZERO.concat(
    mp ? [['fixedFee', 'fixed or handling fee per unit']] : [['discount', 'discount you fund']]
  );
  for (const [key, label] of optional) {
    const v = inp[key];
    if (v === null || v === undefined) { val[key] = 0; zeroed.push(label); }
    else if (Number.isNaN(v)) { errors.push(`${cap(label)} is not a number.`); val[key] = 0; }
    else val[key] = v;
  }
  if (Number.isNaN(inp.plannedUnits)) errors.push('Planned units is not a number.');
  if (Number.isNaN(inp.mrp)) errors.push('MRP is not a number.');

  // 3. Range checks
  const g = num(inp.gst), price = num(inp.price), cost = num(inp.cost), mrp = num(inp.mrp);
  if (g !== null && (g < 0 || g > 100)) errors.push('GST rate must be between 0 and 100.');
  if (price !== null && price <= 0) errors.push('Selling price must be more than zero.');
  if (cost !== null && cost < 0) errors.push('Product cost cannot be negative.');
  const pct = (v, label, inclusive = true) => {
    if (v === null || v === undefined || Number.isNaN(v)) return;
    if (v < 0 || v > 100 || (!inclusive && v >= 100)) errors.push(`${label} must be ${inclusive ? 'between 0 and 100' : 'at least 0 and below 100'}.`);
  };
  if (mp) pct(num(inp.commission), 'Commission %');
  if (!mp && !tradeMode) pct(num(inp.platMargin), 'Platform margin %');
  pct(val.adsPct, 'Ad or visibility spend %');
  pct(val.writeoff, 'Write-off %', false);
  pct(val.shortfall, 'Fill-rate shortfall %', false);
  pct(val.penalty, 'Penalty %');
  if (!mp && inp.discountUnit === 'pct') pct(val.discount, 'Discount %');
  if (val.payDays < 0) errors.push('Payment days cannot be negative.');
  if (val.costOfMoney < 0) errors.push('Cost of money cannot be negative.');
  for (const key of ['packaging', 'inbound', 'oneTimeFee', 'fixedFee', 'discount']) {
    if (val[key] < 0) { errors.push('Amounts cannot be negative.'); break; }
  }
  const tp = num(inp.tradePrice);
  if (tradeMode && tp !== null && tp < 0) errors.push('Trade price cannot be negative.');
  if (mrp !== null && price !== null && g !== null && price > 0) {
    // MRP is printed with GST in it, so compare on the same basis.
    const gross = inp.priceInclGst ? price : price * (1 + g / 100);
    if (gross > mrp + 1e-9) errors.push('Your selling price (with GST) is above the MRP. Check both numbers.');
  }

  if (errors.length || !(gstOk && priceOk && costOk && termOk)) {
    return { ok: false, errors: unique(errors), warnings, zeroed };
  }

  // 4. The maths. calc() moves in a straight line with price, trade price and ad %, which is how break-evens are found.
  const gr = g / 100;
  const feeGst = inp.feeGstClaim ? 0 : (num(inp.feeGstRate) || 0) / 100;
  const units = num(inp.plannedUnits);
  const k = (val.costOfMoney / 100) * val.payDays / 365; // cost of waiting, as a share of the payout
  const tradeNetTyped = tradeMode ? (inp.tradeInclGst ? tp / (1 + gr) : tp) : null;

  function calc(o = {}) {
    const N = o.N !== undefined ? o.N : (inp.priceInclGst ? price / (1 + gr) : price);
    const G = N * (1 + gr);
    const baseOf = (b) => (b === 'mrp' ? (mrp === null ? G : mrp) : b === 'gross' ? G : N);
    const adsPct = o.adsPct !== undefined ? o.adsPct : val.adsPct;
    const ads = adsPct / 100 * baseOf(inp.adsBase === 'gross' ? 'gross' : 'net');
    let platformShare, discount = 0, revenue;
    if (mp) {
      platformShare = (inp.commission / 100) * baseOf(inp.commBase) + val.fixedFee;
      revenue = N;
    } else {
      revenue = o.T !== undefined ? o.T : (tradeMode ? tradeNetTyped : N * (1 - inp.platMargin / 100));
      platformShare = N - revenue;
      discount = inp.discountUnit === 'pct' ? val.discount / 100 * N : val.discount;
    }
    const gstPlatform = mp ? feeGst * platformShare : 0;
    const gstAds = feeGst * ads;
    const payout = mp
      ? N - platformShare - ads - gstPlatform - gstAds
      : revenue - discount - ads - gstAds;
    const w = val.writeoff / 100, s = val.shortfall / 100;
    const writeoff = w * cost / (1 - w);
    const penalty = (val.penalty / 100) * s * revenue / (1 - s);
    const waiting = payout * k;
    const oneTime = units > 0 ? val.oneTimeFee / units : 0;
    const own = cost + val.packaging + val.inbound;
    const keep = payout - own - writeoff - penalty - waiting - oneTime;
    return { N, G, ads, platformShare, discount, payout, writeoff, penalty, waiting, oneTime, own, keep, gstPlatform, gstAds };
  }

  const r = calc();
  const marginPct = r.N > 0 ? r.keep / r.N * 100 : NaN;

  // Straight-line solve: where does f(x) reach zero, using f(0) and f(1).
  // wantRising: price lifts what you keep (slope above zero); ad spend lowers it (slope below zero).
  const root = (f, wantRising = true) => {
    const f0 = f(0), slope = f(1) - f0;
    const good = wantRising ? slope > 1e-12 : slope < -1e-12;
    return good ? -f0 / slope : null;
  };

  const beRaw = root((x) => calc(tradeMode ? { T: x } : { N: x }).keep);
  const beName = tradeMode ? 'Break-even trade price' : 'Break-even selling price';
  const withGst = tradeMode ? inp.tradeInclGst : inp.priceInclGst;
  let breakEven = null, breakEvenNote = '';
  const breakEvenLabel = beName + (withGst ? ' (with GST)' : ' (without GST)');
  if (beRaw === null) {
    breakEvenNote = 'There is no break-even price on these terms: each extra rupee of price goes to the platform and its fees.';
  } else if (beRaw < 0) {
    breakEven = 0;
    breakEvenNote = 'You keep money even at a price of zero on these terms. Check your inputs.';
  } else {
    breakEven = withGst ? beRaw * (1 + gr) : beRaw;
    if (!tradeMode && mrp !== null) {
      const gross = inp.priceInclGst ? breakEven : breakEven * (1 + gr);
      if (gross > mrp) breakEvenNote = 'This is above your MRP, so at this MRP you cannot reach break-even by raising the price.';
    }
  }

  // Break-even ad spend %: the ad % (on the base you chose) where you keep nothing.
  const beAdsRaw = root((x) => calc({ adsPct: x }).keep, false);
  let breakEvenAds = null, breakEvenAdsNote = '';
  const adBase = calc().N;
  if (beAdsRaw === null && adBase > 0) breakEvenAdsNote = 'Ad spend does not reduce what you keep on these terms.';
  else if (beAdsRaw !== null && beAdsRaw < 0) breakEvenAdsNote = 'You lose money even with no ad spend at all.';
  else if (beAdsRaw !== null) breakEvenAds = beAdsRaw;

  // The "where the money goes" bar, as shares of the net selling price.
  const parts = [
    { key: 'platform', label: mp ? 'Platform commission and fees' : 'Platform margin and discounts', value: mp ? r.platformShare + r.gstPlatform : r.platformShare + r.discount },
    { key: 'ads', label: 'Ads and visibility', value: r.ads + r.gstAds },
    { key: 'own', label: 'Your product, packaging and freight', value: r.own },
    { key: 'writeoff', label: 'Damage and expiry write-offs', value: r.writeoff },
    { key: 'penalty', label: 'Short-supply penalty', value: r.penalty },
    { key: 'cost', label: 'Waiting for payment and one-time fee', value: r.waiting + r.oneTime },
    { key: 'keep', label: 'What you keep', value: Math.max(r.keep, 0) }
  ];
  const scale = Math.max(r.N, parts.reduce((a, p) => a + Math.max(p.value, 0), 0), 1e-9);
  const bar = parts.map((p) => ({ ...p, share: Math.max(p.value, 0) / scale * 100 }));

  if (r.keep < 0) warnings.push('On these terms you lose money on every unit sold.');
  if (!mp && r.platformShare < 0) warnings.push('The trade price is higher than the net selling price. Check which price you typed.');
  if (!mp && r.payout < 0) warnings.push('After discounts and ads, the platform would pay you a negative amount. Check your terms.');
  if (val.oneTimeFee > 0 && !(units > 0)) warnings.push('A one-time fee is typed but not the planned units, so it is not in the per-unit figure.');

  return {
    ok: true, errors, warnings, zeroed, model: mp ? 'mp' : 'bs', tradeMode,
    netPrice: r.N, grossPrice: r.G, payout: r.payout, platformShare: r.platformShare, discount: r.discount,
    ads: r.ads, gstOnFees: r.gstPlatform + r.gstAds, ownCost: r.own, writeoff: r.writeoff, penalty: r.penalty,
    waiting: r.waiting, oneTime: r.oneTime, keep: r.keep, marginPct,
    plannedUnits: units > 0 ? units : null, totalKeep: units > 0 ? r.keep * units : null,
    breakEven, breakEvenLabel, breakEvenNote, breakEvenAds, breakEvenAdsNote, bar
  };
}
