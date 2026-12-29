// margin-engine.js: the shared maths entry point for the YAE free tools
// (Margin Reality Check now; Ad Budget Planner and Marketplace Profit Calculator later).
//
// Format: ES module, no DOM. Import it with <script type="module"> or `import`.
// It is NOT a plain script (engine.js uses `export`). All calculation code lives, unchanged,
// in ./engine.js (the original author's file). This file only re-exports it and adds
// Indian rupee formatting, which the original kept inside app.js.
//
// Units: percent inputs are "as printed" (18 means 18%). Money is rupees per unit shipped.
// Outputs that are ratios (margin, ACOS, TACoS) are fractions (0.25 means 25%).
//
// ---------- From engine.js ----------
//
// evaluate(raw) -> result            One product, everything at once. `raw` fields:
//   price, gstPercent, referralMode ('percent'|'amount'), referralPercent, referralAmount,
//   referralBase ('inclusive'|'exclusive'), closingFee, fulfilmentFee, storageFee,
//   claimCredit (false = fees carry GST on top), feeGstPercent, productCost, otherCost,
//   returnPercent, resalePercent, returnCost, adBasis ('exclusive'|'inclusive'),
//   conversionPercent, plannedAcosPercent, targetMarginPercent.
//   result: { inputs, lines, hasPrice, profitable,
//     contribution          contribution per unit before ads (rupees)
//     margin                contribution / kept revenue, or null
//     adSaleValue           sales per order as the ad report counts it (net or gross of GST)
//     breakEvenAcos         contribution / adSaleValue, or null with no price
//     breakEvenRoas         adSaleValue / contribution, or null if not profitable
//     acosOnNet, acosOnInclusive   break-even ACOS on each GST basis
//     maxCpc                contribution * conversion rate, or null if not profitable
//     minimumPrice          price for zero contribution, or null if impossible
//     targetPrice           price for the target margin, or null
//     adCost, profitAfterAds   at the planned ACOS }
//
// normaliseInputs(raw) -> inputs     Cleans a raw form/row into fractions and numbers.
// contribution(inputs, price?) -> lines   Per-unit lines incl. .contribution, .netPrice, .gstAmount.
// minimumPrice(inputs, targetMargin=0) -> number|null
// waterfall(result) -> [{label, value, kind?}]   Steps from customer price to profit after ads.
// readProducts(rows, fileName, settings) -> {products, skipped}   CSV rows (header row first).
//   settings: { referralBase, claimCredit, feeGstPercent, adBasis }. Throws FileError.
// summariseCatalogue(products) -> {count, losing, losingUnits, contribution, adSales,
//   hasUnits, breakEvenTacos}
// productsToCsv(products) -> string; csvCell(value) -> string (formula-safe)
// cleanNumber(value) -> number; cleanText(value) -> string; TEMPLATE_HEADERS; FileError.
//
// ---------- Added here ----------
//
// formatRupees(value) -> string      Whole rupees, Indian grouping: 123456 -> "₹1,23,456". null -> "None".
// formatRupeesExact(value) -> string Two decimals: 1299.5 -> "₹1,299.50". null -> "None".
// formatPercent(fraction, places=1) -> string   0.256 -> "25.6%". null -> "None".
// formatNumber(value) -> string      Indian grouping, no symbol: 1234567 -> "12,34,567".
// grossToNet(price, gstPercent) -> number   price / (1 + gst), the sale value without GST.
// netToGross(net, gstPercent) -> number     net * (1 + gst).

export * from './engine.js';

const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const rupeesExact = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const plain = new Intl.NumberFormat('en-IN');

export const formatRupees = (value) => (value === null || value === undefined ? 'None' : rupees.format(value));
export const formatRupeesExact = (value) => (value === null || value === undefined ? 'None' : rupeesExact.format(value));
export const formatPercent = (fraction, places = 1) => (fraction === null || fraction === undefined ? 'None' : `${(fraction * 100).toFixed(places)}%`);
export const formatNumber = (value) => plain.format(value);
export const grossToNet = (price, gstPercent) => price / (1 + gstPercent / 100);
export const netToGross = (net, gstPercent) => net * (1 + gstPercent / 100);
