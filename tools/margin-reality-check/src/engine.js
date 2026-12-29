// All the arithmetic lives here. No DOM, so it runs in the browser and under Node tests.

export class FileError extends Error {}

// ---------- cleaning ----------

export function cleanText(value) {
  if (value === null || value === undefined) return '';
  let text = String(value).trim();
  const armoured = text.match(/^="(.*)"$/);
  if (armoured) text = armoured[1].trim();
  return text;
}

export function cleanNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const text = cleanText(value);
  if (!text) return 0;
  const stripped = text.replace(/[^\d.\-]/g, '');
  const number = Number(stripped);
  return stripped && Number.isFinite(number) ? number : 0;
}

const amount = (value) => Math.max(0, cleanNumber(value));
const share = (value) => Math.min(1, amount(value) / 100);

// ---------- one product ----------

// Percent fields arrive as printed: 18 means 18%. Money fields are per unit, excluding GST on fees.
export function normaliseInputs(raw) {
  return {
    price: amount(raw.price),
    gst: amount(raw.gstPercent) / 100,
    referralMode: raw.referralMode === 'amount' ? 'amount' : 'percent',
    referralRate: share(raw.referralPercent),
    referralAmount: amount(raw.referralAmount),
    referralBase: raw.referralBase === 'exclusive' ? 'exclusive' : 'inclusive',
    closingFee: amount(raw.closingFee),
    fulfilmentFee: amount(raw.fulfilmentFee),
    storageFee: amount(raw.storageFee),
    claimCredit: raw.claimCredit !== false,
    feeGst: amount(raw.feeGstPercent) / 100,
    productCost: amount(raw.productCost),
    otherCost: amount(raw.otherCost),
    returnRate: share(raw.returnPercent),
    resaleShare: share(raw.resalePercent),
    returnCost: amount(raw.returnCost),
    adBasis: raw.adBasis === 'inclusive' ? 'inclusive' : 'exclusive',
    conversionRate: share(raw.conversionPercent),
    plannedAcos: amount(raw.plannedAcosPercent) / 100,
    targetMargin: Math.min(0.99, amount(raw.targetMarginPercent) / 100),
  };
}

const feeMultiplier = (i) => (i.claimCredit ? 1 : 1 + i.feeGst);

// Everything per unit shipped, so returned units are carried as a share of each unit.
export function contribution(i, price = i.price) {
  const netPrice = price / (1 + i.gst);
  const kept = 1 - i.returnRate;
  const k = feeMultiplier(i);
  const referralBase = i.referralBase === 'inclusive' ? price : netPrice;
  const referral = (i.referralMode === 'amount' ? i.referralAmount : i.referralRate * referralBase) * kept * k;
  const lines = {
    gstAmount: price - netPrice,
    netPrice,
    refunded: netPrice * i.returnRate,
    keptRevenue: netPrice * kept,
    referral,
    closing: i.closingFee * k,
    fulfilment: i.fulfilmentFee * k,
    storage: i.storageFee * k,
    productSold: i.productCost * kept,
    stockLost: i.productCost * i.returnRate * (1 - i.resaleShare),
    returnHandling: i.returnCost * i.returnRate * k,
    other: i.otherCost,
  };
  const costs = lines.referral + lines.closing + lines.fulfilment + lines.storage + lines.productSold +
    lines.stockLost + lines.returnHandling + lines.other;
  return { ...lines, contribution: lines.keptRevenue - costs };
}

// Contribution is a straight line in price, so the price for a target margin has a direct formula.
export function minimumPrice(i, targetMargin = 0) {
  const kept = 1 - i.returnRate;
  if (kept <= 0) return null;
  const k = feeMultiplier(i);
  const netPerRupee = 1 / (1 + i.gst);
  const referralPerRupee = i.referralMode === 'percent'
    ? i.referralRate * (i.referralBase === 'inclusive' ? 1 : netPerRupee) * kept * k
    : 0;
  const slope = netPerRupee * kept * (1 - targetMargin) - referralPerRupee;
  if (slope <= 0) return null;
  const fixed = contribution(i, 0).contribution;
  return -fixed / slope;
}

export function evaluate(raw) {
  const i = normaliseInputs(raw);
  const lines = contribution(i);
  const cm = lines.contribution;
  const adSaleValue = i.adBasis === 'inclusive' ? i.price : lines.netPrice;
  const hasPrice = i.price > 0;
  const profitable = hasPrice && cm > 0;
  const breakEvenAcos = hasPrice ? cm / adSaleValue : null;
  const adCost = i.plannedAcos * adSaleValue;
  return {
    inputs: i,
    lines,
    hasPrice,
    profitable,
    contribution: cm,
    margin: lines.keptRevenue > 0 ? cm / lines.keptRevenue : null,
    adSaleValue,
    breakEvenAcos,
    breakEvenRoas: profitable ? adSaleValue / cm : null,
    acosOnNet: hasPrice ? cm / lines.netPrice : null,
    acosOnInclusive: hasPrice ? cm / i.price : null,
    maxCpc: profitable ? cm * i.conversionRate : null,
    minimumPrice: minimumPrice(i, 0),
    targetPrice: minimumPrice(i, i.targetMargin),
    adCost,
    profitAfterAds: cm - adCost,
  };
}

// Steps for the waterfall, from the customer's price down to contribution and profit after ads.
export function waterfall(result) {
  const { lines, adCost, profitAfterAds, inputs } = result;
  const rows = [
    { label: 'Customer pays', value: inputs.price, kind: 'total' },
    { label: 'GST on the sale', value: -lines.gstAmount },
    { label: 'Refunds on returns', value: -lines.refunded },
    { label: 'Referral fee', value: -lines.referral },
    { label: 'Closing, fulfilment, storage', value: -(lines.closing + lines.fulfilment + lines.storage) },
    { label: 'Product cost', value: -lines.productSold },
    { label: 'Returns: stock lost, handling', value: -(lines.stockLost + lines.returnHandling) },
    { label: 'Inbound and packaging', value: -lines.other },
    { label: 'Contribution before ads', value: lines.contribution, kind: 'total' },
  ];
  if (adCost > 0) {
    rows.push({ label: 'Ads at planned ACOS', value: -adCost }, { label: 'Profit after ads', value: profitAfterAds, kind: 'total' });
  }
  return rows;
}

// ---------- many products ----------

const COLUMN_NAMES = {
  sku: ['sku'],
  price: ['price', 'selling price', 'customer price'],
  gstPercent: ['gst percent', 'gst'],
  referralPercent: ['referral percent', 'referral'],
  referralAmount: ['referral amount'],
  closingFee: ['closing fee'],
  fulfilmentFee: ['fulfilment fee', 'fulfillment fee'],
  storageFee: ['storage fee'],
  productCost: ['product cost', 'cost'],
  otherCost: ['inbound and packaging'],
  returnPercent: ['return percent'],
  resalePercent: ['resale percent'],
  returnCost: ['return cost'],
  units: ['units per month', 'units'],
};

export const TEMPLATE_HEADERS = ['SKU', 'Price', 'GST percent', 'Referral percent', 'Referral amount', 'Closing fee', 'Fulfilment fee',
  'Storage fee', 'Product cost', 'Inbound and packaging', 'Return percent', 'Resale percent', 'Return cost', 'Units per month'];

const normaliseHeader = (header) => cleanText(header).toLowerCase().replace(/[_%]/g, ' ').replace(/\s+/g, ' ').trim();

export function mapProductColumns(headers) {
  const names = headers.map(normaliseHeader);
  const columns = {};
  for (const [field, options] of Object.entries(COLUMN_NAMES)) {
    const index = names.findIndex((name) => options.includes(name));
    if (index !== -1) columns[field] = index;
  }
  return columns;
}

// settings holds the page-wide choices: referral base, GST credit, fee GST, ad basis.
export function readProducts(rows, fileName, settings = {}) {
  const headerIndex = rows.slice(0, 10).findIndex((row) => {
    const c = mapProductColumns(row ?? []);
    return c.sku !== undefined && c.price !== undefined;
  });
  if (headerIndex === -1) {
    throw new FileError(`${fileName} needs SKU and Price columns. Use Download template on this page, fill it in and try again.`);
  }
  const columns = mapProductColumns(rows[headerIndex]);
  const products = [];
  let skipped = 0;
  for (const row of rows.slice(headerIndex + 1)) {
    if (!row || !row.some((cell) => cleanText(cell))) continue;
    const sku = cleanText(row[columns.sku]);
    const raw = { ...settings };
    for (const [field, index] of Object.entries(columns)) {
      if (field !== 'sku') raw[field] = row[index];
    }
    if (!sku || cleanNumber(raw.price) <= 0) {
      skipped += 1;
      continue;
    }
    if (cleanNumber(raw.referralAmount) > 0 && cleanNumber(raw.referralPercent) === 0) raw.referralMode = 'amount';
    products.push({ sku, units: amount(raw.units), result: evaluate(raw) });
  }
  if (!products.length) throw new FileError(`${fileName} has no rows with both a SKU and a price.`);
  return { products, skipped };
}

// Weighted by units, so a best-seller counts for more than a slow mover. Missing units count as one each.
export function summariseCatalogue(products) {
  const hasUnits = products.some((p) => p.units > 0);
  const summary = { count: products.length, losing: 0, losingUnits: 0, contribution: 0, adSales: 0, hasUnits };
  for (const { units, result } of products) {
    const weight = hasUnits ? units : 1;
    summary.contribution += result.contribution * weight;
    summary.adSales += result.adSaleValue * weight;
    if (result.contribution <= 0) {
      summary.losing += 1;
      summary.losingUnits += units;
    }
  }
  summary.breakEvenTacos = summary.adSales > 0 ? summary.contribution / summary.adSales : null;
  return summary;
}

// ---------- export ----------

export const csvCell = (value) => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value);
  let text = String(value);
  // Text from a file must not run as a formula when the CSV is opened in a spreadsheet.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const rounded = (value, places = 2) => (value === null || value === undefined ? null : Number(value.toFixed(places)));
const percent = (value) => (value === null || value === undefined ? null : rounded(value * 100));

export function productsToCsv(products) {
  const header = ['SKU', 'Price', 'Units per month', 'Contribution per unit', 'Margin %', 'Break-even ACOS %', 'Break-even ROAS', 'Minimum price'];
  const lines = products.map(({ sku, units, result }) => [sku, result.inputs.price, units, rounded(result.contribution), percent(result.margin),
    percent(result.profitable ? result.breakEvenAcos : null), rounded(result.breakEvenRoas), rounded(result.minimumPrice)].map(csvCell).join(','));
  return [header.join(','), ...lines].join('\r\n');
}
