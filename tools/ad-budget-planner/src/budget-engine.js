// budget-engine.js: the Ad Budget Planner maths. Pure functions, no DOM, runs in the browser and in Node.
//
// It sits on top of the Margin engine (engine.js, copied unchanged): contribution per unit, break-even ACOS and
// the GST handling come from evaluate(). This file adds the goal -> orders -> clicks -> spend chain.
//
// plan(raw) -> result. `raw` fields (percent fields as printed: 18 means 18%; blank = not entered):
//   goalMode 'rupees'|'units', goal         sales goal for the month, on the ad-report basis (rupees) or in units
//   adSharePercent                          share of the goal that comes from ads
//   price                                   what the customer pays (with GST when gstApplies, else the price you type)
//   gstApplies (bool), gstPercent           false: the price typed has no GST in it, so GST counts as 0
//   adBasis 'inclusive'|'exclusive'         does your ad report count sales with or without GST
//   conversionPercent, cpc, plannedAcosPercent
//   beMode 'costs'|'typed', typedAcosPercent   work break-even ACOS out from costs, or use the one typed in
//   costs mode also uses the Margin fields: referralPercent, referralBase, closingFee, fulfilmentFee, storageFee,
//   productCost, otherCost, returnPercent, resalePercent, returnCost, claimCredit, feeGstPercent.
//
// result: { empty, ok, problems[], warnings[], ...figures }
//   reportPrice        price per order on the ad-report basis
//   contribution       contribution per unit before ads (rupees)
//   breakEvenAcos, breakEvenRoas, maxCpc
//   goalSales, adSales, orders, clicks
//   spendFromCpc       clicks x CPC
//   spendFromAcos      ad sales x planned ACOS (null if no planned ACOS)
//   impliedAcos        CPC / (report price x conversion rate): the ACOS your CPC and conversion rate really give
//   profitAfterAds     orders x contribution - spendFromCpc (ad-driven orders only)
//   profitAtPlanned    orders x contribution - spendFromAcos
//   plannedStatus, impliedStatus   'safe' | 'tight' | 'losing' (or null)

import { cleanNumber, cleanText, evaluate } from './engine.js';

export const TIGHT_SHARE = 0.8; // our own rule of thumb: within 20% of break-even counts as tight

const blank = (value) => cleanText(value) === '';
const num = (value) => cleanNumber(value);

export function acosStatus(acos, breakEven) {
  if (acos === null || acos === undefined || breakEven === null || breakEven === undefined) return null;
  if (!(breakEven > 0) || acos > breakEven) return 'losing';
  return acos >= breakEven * TIGHT_SHARE ? 'tight' : 'safe';
}

export function plan(raw) {
  const result = { empty: false, ok: false, problems: [], warnings: [] };
  const keyFields = ['goal', 'price', 'adSharePercent', 'conversionPercent', 'cpc'];
  if (keyFields.every((f) => blank(raw[f]))) {
    result.empty = true;
    return result;
  }

  const gstApplies = raw.gstApplies !== false;
  const typed = raw.beMode === 'typed';
  const marginRaw = {
    ...raw,
    gstPercent: gstApplies ? raw.gstPercent : 0,
    adBasis: gstApplies && raw.adBasis === 'exclusive' ? 'exclusive' : 'inclusive',
    referralMode: 'percent',
    claimCredit: raw.claimCredit !== false,
  };
  const r = evaluate(marginRaw);
  const price = r.inputs.price;
  const reportPrice = r.adSaleValue;
  const conversion = num(raw.conversionPercent) / 100;
  const share = num(raw.adSharePercent) / 100;
  const cpc = Math.max(0, num(raw.cpc));
  const goal = Math.max(0, num(raw.goal));
  const units = raw.goalMode === 'units';
  const hasPlanned = !blank(raw.plannedAcosPercent);
  const planned = hasPlanned ? Math.max(0, num(raw.plannedAcosPercent)) / 100 : null;

  // ---------- problems that stop the numbers ----------
  const { problems, warnings } = result;
  if (!(price > 0)) problems.push('Enter the price the customer pays.');
  if (!(goal > 0)) problems.push(units ? 'Enter your monthly sales goal in units.' : 'Enter your monthly sales goal in rupees.');
  if (blank(raw.adSharePercent) || !(share > 0)) problems.push('Enter the share of your sales that comes from ads.');
  else if (share > 1) problems.push('The share of sales from ads cannot be above 100%.');
  if (blank(raw.conversionPercent) || !(conversion > 0)) problems.push('Enter a conversion rate above 0%. At 0% no number of clicks ever gives an order, so clicks needed cannot be worked out.');
  else if (conversion > 1) problems.push('A conversion rate cannot be above 100%.');
  if (!(cpc > 0)) problems.push('Enter your expected CPC (cost per click) in rupees.');
  if (typed && (blank(raw.typedAcosPercent) || !(num(raw.typedAcosPercent) > 0))) problems.push('Enter your break-even ACOS, or switch to "Work it out from my costs".');
  if (hasPlanned && cleanNumber(raw.plannedAcosPercent) < 0) problems.push('Planned ACOS cannot be negative.');

  // ---------- break-even ----------
  let contribution = r.contribution;
  let breakEvenAcos = r.breakEvenAcos;
  if (typed) {
    breakEvenAcos = num(raw.typedAcosPercent) / 100;
    contribution = breakEvenAcos * reportPrice;
  }
  const profitable = price > 0 && contribution > 0;
  const breakEvenRoas = breakEvenAcos > 0 ? 1 / breakEvenAcos : null;
  const maxCpc = breakEvenAcos > 0 ? breakEvenAcos * reportPrice * conversion : null;
  Object.assign(result, { reportPrice, contribution, breakEvenAcos, breakEvenRoas, maxCpc, profitable, marginResult: r, typed });

  if (problems.length) return result;

  // ---------- the goal -> clicks -> spend chain ----------
  const goalSales = units ? goal * reportPrice : goal;
  const adSales = goalSales * share;
  const orders = adSales / reportPrice;
  const clicks = orders / conversion;
  const spendFromCpc = clicks * cpc;
  const spendFromAcos = hasPlanned ? adSales * planned : null;
  const impliedAcos = cpc / (reportPrice * conversion);
  const profitAfterAds = orders * contribution - spendFromCpc;
  const profitAtPlanned = hasPlanned ? orders * contribution - spendFromAcos : null;
  const plannedStatus = hasPlanned ? acosStatus(planned, breakEvenAcos) : null;
  const impliedStatus = acosStatus(impliedAcos, breakEvenAcos);
  Object.assign(result, {
    ok: true, goalSales, adSales, orders, clicks, spendFromCpc, spendFromAcos, impliedAcos, planned,
    profitAfterAds, profitAtPlanned, plannedStatus, impliedStatus, hasPlanned, conversion, cpc,
  });

  // ---------- warnings ----------
  if (!(breakEvenAcos > 0)) {
    warnings.push({ level: 'bad', text: typed ? 'Your break-even ACOS is zero or below, so any ad spend loses money.' : 'Each unit loses money before any ad spend, so no ACOS can break even. Fix price, cost or fees first.' });
  }
  if (hasPlanned && breakEvenAcos > 0 && planned > breakEvenAcos) {
    warnings.push({ level: 'bad', text: `Your target ACOS is above break-even. You plan ${pct(planned)} but break-even is ${pct(breakEvenAcos)}, so every ad order would lose money at your target.` });
  }
  if (maxCpc !== null && cpc > maxCpc) {
    warnings.push({ level: 'bad', text: `Your CPC is above your maximum CPC. At ${rs(cpc)} a click and ${pct(conversion)} conversion you pay more per order than the order earns. Your maximum CPC is ${rs(maxCpc)}.` });
  }
  if (hasPlanned && Math.abs(impliedAcos - planned) > 0.005) {
    warnings.push({ level: 'note', text: `Your CPC and conversion rate imply an ACOS of ${pct(impliedAcos)}, not the ${pct(planned)} you planned. The two spend figures differ for that reason. Change the CPC, the conversion rate or the planned ACOS until they agree.` });
  }
  if (breakEvenAcos > 1) warnings.push({ level: 'note', text: 'Break-even ACOS is above 100%. Check your price, costs and GST settings.' });
  if (gstApplies && blank(raw.gstPercent) && !typed) warnings.push({ level: 'note', text: 'GST rate is blank, so GST is counted as 0%. Enter your product GST rate.' });
  return result;
}

const pct = (fraction) => `${(fraction * 100).toFixed(1)}%`;
const rs = (value) => `₹${value.toFixed(2)}`;
