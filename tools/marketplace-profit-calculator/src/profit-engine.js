// profit-engine.js: the maths for the Marketplace Profit Calculator (Flipkart / Meesho / Myntra).
// Pure ES module, no DOM. Built on the Margin Reality Check engine (copied into this folder):
// it reuses the same cleaning helpers, the GST-credit setting, the "kept share" return logic and the
// rupee formatting, but with a seller-typed fee layout instead of Amazon's.
//
// No marketplace rates live here. Every fee is typed by the seller. The marketplace picker only
// changes labels and hints on the page; it never reaches this file.
//
// Percent inputs are "as printed" (18 means 18%). Money is rupees per order placed.
//
// evaluate(raw) -> result. raw fields:
//   price, priceIncludesGst (bool), chargeGst (bool), gstPercent,
//   productCost, packaging, inbound,
//   commissionMode ('percent'|'amount'), commissionValue, commissionBase ('net'|'gross'),
//   fixedFee, collectionMode ('percent'|'amount'), collectionValue, collectionBase ('net'|'gross'),
//   shippingFee, claimCredit (bool), feeGstPercent,
//   returnPercent, resalePercent, returnShipping, otherReturnFees,
//   adSpend, targetMarginPercent.
//   result: { inputs, lines, hasPrice, deliveredProfit, returnLoss, profitSold, margin, deliveredMargin,
//     breakEvenPrice, targetPrice, breakEvenAd, profitAfterAds, breakEvenPriceGross }

import { cleanNumber } from './margin-engine.js';

export { formatRupees, formatRupeesExact, formatPercent, formatNumber, grossToNet, netToGross } from './margin-engine.js';

const amount = (value) => Math.max(0, cleanNumber(value));
const share = (value) => Math.min(1, amount(value) / 100);
const mode = (value) => (value === 'amount' ? 'amount' : 'percent');
const base = (value) => (value === 'gross' ? 'gross' : 'net');

export function normaliseInputs(raw) {
  return {
    price: amount(raw.price),
    priceIncludesGst: raw.priceIncludesGst !== false,
    chargeGst: raw.chargeGst !== false,
    gst: amount(raw.gstPercent) / 100,
    productCost: amount(raw.productCost),
    packaging: amount(raw.packaging),
    inbound: amount(raw.inbound),
    commissionMode: mode(raw.commissionMode),
    commissionRate: share(raw.commissionValue),
    commissionAmount: amount(raw.commissionValue),
    commissionBase: base(raw.commissionBase),
    fixedFee: amount(raw.fixedFee),
    collectionMode: mode(raw.collectionMode),
    collectionRate: share(raw.collectionValue),
    collectionAmount: amount(raw.collectionValue),
    collectionBase: base(raw.collectionBase),
    shippingFee: amount(raw.shippingFee),
    claimCredit: raw.claimCredit !== false,
    feeGst: amount(raw.feeGstPercent) / 100,
    returnRate: share(raw.returnPercent),
    resaleShare: share(raw.resalePercent),
    returnShipping: amount(raw.returnShipping),
    otherReturnFees: amount(raw.otherReturnFees),
    adSpend: amount(raw.adSpend),
    targetMargin: Math.min(0.99, amount(raw.targetMarginPercent) / 100),
  };
}

const feeMultiplier = (i) => (i.claimCredit ? 1 : 1 + i.feeGst);

// Price without GST. If the seller does not charge GST, the price is the sale value.
export const netOf = (i, price) => (i.chargeGst && i.priceIncludesGst ? price / (1 + i.gst) : price);
// Price the customer pays.
export const grossOf = (i, price) => (i.chargeGst ? netOf(i, price) * (1 + i.gst) : netOf(i, price));

// Everything per order placed. A returned order earns nothing and loses the return costs.
export function lines(i, price = i.price) {
  const net = netOf(i, price);
  const gross = grossOf(i, price);
  const k = feeMultiplier(i);
  const on = (which) => (which === 'gross' ? gross : net);
  const commission = i.commissionMode === 'amount' ? i.commissionAmount : i.commissionRate * on(i.commissionBase);
  const collection = i.collectionMode === 'amount' ? i.collectionAmount : i.collectionRate * on(i.collectionBase);
  const feesBeforeGst = commission + i.fixedFee + collection + i.shippingFee;
  const fees = feesBeforeGst * k;
  const ownCosts = i.productCost + i.packaging + i.inbound;
  const deliveredProfit = net - fees - ownCosts;
  const returnFees = (i.returnShipping + i.otherReturnFees) * k;
  const stockLost = i.productCost * (1 - i.resaleShare);
  const returnLoss = returnFees + stockLost + i.packaging + i.inbound;
  const kept = 1 - i.returnRate;
  const profitSold = kept * deliveredProfit - i.returnRate * returnLoss;
  return {
    net, gross, gstAmount: gross - net, commission, fixedFee: i.fixedFee, collection, shipping: i.shippingFee,
    feesBeforeGst, feeGst: fees - feesBeforeGst, fees, ownCosts, deliveredProfit,
    returnFees, stockLost, returnLoss, kept, profitSold,
  };
}

// Profit is a straight line in price, so each price target has a direct formula.
function priceFor(i, targetMargin) {
  const gap = (p) => lines(i, p).profitSold - targetMargin * lines(i, p).net;
  const at0 = gap(0);
  const slope = gap(1) - at0;
  if (slope <= 0) return null;
  return Math.max(0, -at0 / slope);
}

export function evaluate(raw) {
  const i = normaliseInputs(raw);
  const l = lines(i);
  const hasPrice = i.price > 0;
  const breakEvenPrice = priceFor(i, 0);
  return {
    inputs: i,
    lines: l,
    hasPrice,
    deliveredProfit: l.deliveredProfit,
    returnLoss: l.returnLoss,
    profitSold: l.profitSold,
    margin: hasPrice && l.net > 0 ? l.profitSold / l.net : null,
    deliveredMargin: hasPrice && l.net > 0 ? l.deliveredProfit / l.net : null,
    breakEvenPrice,
    targetPrice: priceFor(i, i.targetMargin),
    breakEvenAd: hasPrice && l.profitSold > 0 ? l.profitSold : null,
    profitAfterAds: l.profitSold - i.adSpend,
  };
}
