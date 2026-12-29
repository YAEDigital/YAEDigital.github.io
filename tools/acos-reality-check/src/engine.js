// All the arithmetic lives here. No DOM, so it runs in the browser, in a worker and under Node tests.

export const GROUPS = {
  stands: { label: 'Stands on its own', advice: 'Candidate to scale. The product pays for its ads by itself.' },
  halo: { label: 'Halo-dependent', advice: 'Keep, but do not scale blindly. It earns through other products.' },
  otherOnly: { label: 'Sells only other products', advice: 'Rework the ad or the listing. The advertised product sold nothing.' },
  losing: { label: 'Losing on both', advice: 'Review bids and targeting. It misses the target even with halo counted.' },
  thin: { label: 'Not enough data', advice: 'Do not judge yet. Too few clicks to tell.' },
};

// Below this many orders a SKU under the click threshold still counts as unproven.
const MIN_ORDERS_FOR_EVIDENCE = 3;
const DUPLICATE_TOLERANCE = 0.005;

export class ReportError extends Error {}

// ---------- cleaning ----------

// Amazon exports wrap IDs as ="123", and print numbers as "₹1,234.50" or "0.72%".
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

// ---------- reading a report ----------

const normalise = (header) => cleanText(header).toLowerCase().replace(/\s+/g, ' ');
// An optional currency suffix: "(₹)", "($)" or "(inr)".
const moneySuffix = String.raw`\s*(\([^a-z]{1,3}\)|\([a-z]{3}\))?`;

const COLUMN_PATTERNS = {
  spend: [new RegExp(`^spend${moneySuffix}$`), new RegExp(`^total cost${moneySuffix}$`)],
  totalSales: [/^\d+ day total sales/, new RegExp(`^sales${moneySuffix}$`)],
  ownSales: [/^\d+ day advertised sku sales/, /^sales \(promoted\)/],
  haloSales: [/^\d+ day other sku sales/, /^sales \(halo\)/],
  orders: [/^\d+ day total orders/, /^purchases$/, /^orders$/],
  clicks: [/^clicks$/],
  impressions: [/^impressions$/],
  sku: [/^advertised sku$/, /^advertised product sku$/],
  asin: [/^advertised asin$/, /^advertised product id$/],
  searchTerm: [/^customer search term$/, /^search term$/],
  targeting: [/^targeting$/],
  matchType: [/^match type$/, /^targeting match type$/],
  campaign: [/^campaign name$/],
  currency: [/^currency$/, /^campaign currency code$/],
  budgetCurrency: [/^budget currency$/],
  date: [/^date$/],
  startDate: [/^start date$/],
  endDate: [/^end date$/],
  dateRange: [/^date range$/],
  adProduct: [/^ad product$/],
};

export function mapColumns(headers) {
  const names = headers.map(normalise);
  const columns = {};
  for (const [field, patterns] of Object.entries(COLUMN_PATTERNS)) {
    for (const pattern of patterns) {
      const index = names.findIndex((name) => pattern.test(name));
      if (index !== -1) { columns[field] = index; break; }
    }
  }
  return columns;
}

// Some exports put notes above the table, so look for the row that names the spend column.
export function findHeaderRow(rows) {
  const limit = Math.min(rows.length, 15);
  for (let i = 0; i < limit; i++) {
    const columns = mapColumns(rows[i] ?? []);
    if (columns.spend !== undefined && columns.clicks !== undefined) return i;
  }
  return -1;
}

export function readReport(rows, fileName) {
  const headerIndex = findHeaderRow(rows);
  if (headerIndex === -1) {
    throw new ReportError(`${fileName} is not an ads report. It needs Spend and Clicks columns. ` +
      'Download the Sponsored Products Advertised Product report and try again.');
  }
  const headers = rows[headerIndex];
  const columns = mapColumns(headers);
  const hasProduct = columns.sku !== undefined || columns.asin !== undefined;
  const hasSplit = columns.ownSales !== undefined && columns.totalSales !== undefined;
  const hasTerms = columns.searchTerm !== undefined;
  if (!hasTerms && hasProduct && !hasSplit) {
    throw new ReportError(`${fileName} has no split between advertised-product sales and other sales, ` +
      'so direct ACOS cannot be worked out. Download the Sponsored Products Advertised Product report.');
  }
  if (!hasTerms && !hasProduct) {
    throw new ReportError(`${fileName} has no Advertised SKU, ASIN or Customer Search Term column. ` +
      'Campaign-level reports cannot show this split. Download the Advertised Product report.');
  }
  const windowHeader = headers.map(normalise).find((name) => /^\d+ day total sales/.test(name));
  return {
    fileName,
    columns,
    rows: rows.slice(headerIndex + 1).filter((row) => row && row.some((cell) => cell !== null && cell !== undefined && cell !== '')),
    isAdvertised: hasProduct && hasSplit,
    isSearchTerm: hasTerms,
    attribution: windowHeader ? `${windowHeader.match(/^(\d+) day/)[1]}-day` : null,
    format: windowHeader ? 'Seller Central report' : 'Ads Console export',
  };
}

// ---------- dates ----------

const pad = (n) => String(n).padStart(2, '0');
const isoFromParts = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

const validDay = (y, m, d) => {
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
};

export function parseDate(value) {
  if (typeof value === 'number' && value > 20000 && value < 80000) {
    const utc = new Date(Date.UTC(1899, 11, 30) + Math.round(value) * 86400000);
    return isoFromParts(utc.getUTCFullYear(), utc.getUTCMonth() + 1, utc.getUTCDate());
  }
  const text = cleanText(value);
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  // 12-Nov-2026: unambiguous, and what a report re-saved in Excel often becomes.
  const named = text.match(/^(\d{1,2})[-\s/]([A-Za-z]{3})[a-z]*\.?[-\s/,]+(\d{4})/);
  if (named && MONTHS[named[2].toLowerCase()]) {
    const [d, m, y] = [Number(named[1]), MONTHS[named[2].toLowerCase()], Number(named[3])];
    return validDay(y, m, d) ? isoFromParts(y, m, d) : null;
  }

  // 12/11/2026 or 12-11-2026. Opening the CSV in Excel on an Indian-locale machine and
  // saving it again writes day-first, so day-first is the default. A first part over 12
  // can only be a day; a second part over 12 means the file is month-first after all.
  const numeric = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (numeric) {
    let [a, b, y] = [Number(numeric[1]), Number(numeric[2]), Number(numeric[3])];
    const [d, m] = b > 12 && a <= 12 ? [b, a] : [a, b];
    return validDay(y, m, d) ? isoFromParts(y, m, d) : null;
  }
  if (/^[A-Za-z]{3,9}\.? \d{1,2},? \d{4}/.test(text)) {
    const parsed = new Date(text);
    if (!Number.isNaN(parsed.getTime())) return isoFromParts(parsed.getFullYear(), parsed.getMonth() + 1, parsed.getDate());
  }
  return null;
}

function rowDates(row, columns) {
  const found = [];
  for (const field of ['date', 'startDate', 'endDate']) {
    if (columns[field] !== undefined) found.push(parseDate(row[columns[field]]));
  }
  if (columns.dateRange !== undefined) {
    const parts = cleanText(row[columns.dateRange]).split(/\s+(?:-|–|to)\s+/);
    for (const part of parts) found.push(parseDate(part));
  }
  return found.filter(Boolean);
}

// ---------- ratios ----------

export const acos = (spend, sales) => (sales > 0 ? spend / sales : null);

// ---------- advertised product analysis ----------

function emptyTotals() {
  return { spend: 0, total: 0, own: 0, halo: 0, clicks: 0, impressions: 0, orders: 0 };
}

function addTo(target, metrics) {
  for (const key of Object.keys(metrics)) target[key] += metrics[key];
}

function rowMetrics(row, c) {
  const total = c.totalSales !== undefined ? cleanNumber(row[c.totalSales]) : 0;
  const own = c.ownSales !== undefined ? cleanNumber(row[c.ownSales]) : 0;
  return {
    spend: cleanNumber(row[c.spend]),
    total,
    own,
    halo: c.haloSales !== undefined ? cleanNumber(row[c.haloSales]) : total - own,
    clicks: cleanNumber(row[c.clicks]),
    impressions: c.impressions !== undefined ? cleanNumber(row[c.impressions]) : 0,
    orders: c.orders !== undefined ? cleanNumber(row[c.orders]) : 0,
  };
}

function summariseReport(report) {
  const { rows, columns: c } = report;
  const totals = emptyTotals();
  const currencies = new Set();
  const adProducts = new Set();
  let first = null;
  let last = null;
  let spendOnRowsWithoutSales = 0;

  for (const row of rows) {
    const metrics = rowMetrics(row, c);
    addTo(totals, metrics);
    if (metrics.total === 0) spendOnRowsWithoutSales += metrics.spend;
    // Ads Console exports can leave the campaign currency blank and fill the budget one.
    const currency = cleanText(row[c.currency] || row[c.budgetCurrency]).toUpperCase();
    if (currency) currencies.add(currency);
    if (c.adProduct !== undefined) {
      const product = cleanText(row[c.adProduct]);
      if (product) adProducts.add(product);
    }
    for (const date of rowDates(row, c)) {
      if (!first || date < first) first = date;
      if (!last || date > last) last = date;
    }
  }
  return { ...report, totals, currencies, adProducts, first, last, spendOnRowsWithoutSales };
}

export function sameExport(a, b) {
  const close = (x, y) => Math.abs(x - y) <= DUPLICATE_TOLERANCE * Math.max(Math.abs(x), Math.abs(y), 1);
  return close(a.totals.spend, b.totals.spend) && close(a.totals.total, b.totals.total);
}

function windowsOverlap(a, b) {
  return a.first && b.first && a.first <= b.last && b.first <= a.last;
}

// Drops a report whose totals match one already kept, since that is the same activity re-exported.
function dropDuplicates(reports) {
  const kept = [];
  const dropped = [];
  for (const report of reports) {
    const match = kept.find((other) => sameExport(report, other));
    if (match) dropped.push({ report, match });
    else kept.push(report);
  }
  return { kept, dropped };
}

export function aggregateSkus(reports) {
  const bySku = new Map();
  const totals = emptyTotals();
  for (const { rows, columns: c } of reports) {
    for (const row of rows) {
      const metrics = rowMetrics(row, c);
      addTo(totals, metrics);
      const sku = c.sku !== undefined ? cleanText(row[c.sku]) : '';
      const asin = c.asin !== undefined ? cleanText(row[c.asin]) : '';
      const key = sku || asin;
      if (!key) continue;
      let entry = bySku.get(key);
      if (!entry) {
        entry = { sku: key, asin, ...emptyTotals() };
        bySku.set(key, entry);
      }
      addTo(entry, metrics);
    }
  }
  const skus = [...bySku.values()].filter((s) => s.spend > 0);
  for (const s of skus) {
    s.reportedAcos = acos(s.spend, s.total);
    s.directAcos = acos(s.spend, s.own);
  }
  skus.sort((a, b) => b.spend - a.spend);
  return { skus, totals };
}

// Clicks at which zero orders is unlikely to be chance: (1 - rate)^n falls under about 5% at n = 3 / rate.
export function evidenceThreshold(orders, clicks) {
  if (!(orders > 0) || !(clicks > 0)) return 0;
  return Math.ceil(3 / (orders / clicks));
}

export function classify(sku, target, minClicks) {
  if (sku.clicks < minClicks && sku.orders < MIN_ORDERS_FOR_EVIDENCE) return 'thin';
  if (sku.own <= 0 && sku.total > 0) return 'otherOnly';
  if (sku.directAcos !== null && sku.directAcos <= target) return 'stands';
  if (sku.reportedAcos !== null && sku.reportedAcos <= target) return 'halo';
  return 'losing';
}

export function flipSummary(skus, target) {
  const summary = { passReported: 0, passDirect: 0, flipped: 0, flippedSpend: 0, totalSpend: 0, otherOnly: 0, otherOnlySpend: 0 };
  for (const s of skus) {
    const reported = s.reportedAcos !== null && s.reportedAcos <= target;
    const direct = s.directAcos !== null && s.directAcos <= target;
    summary.totalSpend += s.spend;
    if (reported) summary.passReported += 1;
    if (direct) summary.passDirect += 1;
    if (reported && !direct) {
      summary.flipped += 1;
      summary.flippedSpend += s.spend;
    }
    if (s.total > 0 && s.own <= 0) {
      summary.otherOnly += 1;
      summary.otherOnlySpend += s.spend;
    }
  }
  return summary;
}

export function groupCounts(skus, target, minClicks) {
  const counts = Object.fromEntries(Object.keys(GROUPS).map((key) => [key, { count: 0, spend: 0 }]));
  for (const s of skus) {
    const group = counts[classify(s, target, minClicks)];
    group.count += 1;
    group.spend += s.spend;
  }
  return counts;
}

// ---------- search term analysis ----------

export function targetingKind(matchType, targeting) {
  const match = cleanText(matchType).toLowerCase();
  const target = cleanText(targeting).toLowerCase();
  if (match === 'targeting_expression_predefined' || target === '*' ||
    /^(close-match|loose-match|substitutes|complements)$/.test(target)) return 'Automatic';
  if (/^(exact|phrase|broad)$/.test(match) || target.startsWith('keyword-group')) return 'Keyword';
  if (match === 'targeting_expression' || /^(asin|category|price)|category=/.test(target)) return 'Product or category';
  return 'Other';
}

export function analyseSearchTerms(reports) {
  const byTerm = new Map();
  const byKind = new Map();
  const totals = emptyTotals();
  for (const { rows, columns: c } of reports) {
    for (const row of rows) {
      const metrics = rowMetrics(row, c);
      addTo(totals, metrics);
      const kind = targetingKind(row[c.matchType], row[c.targeting]);
      byKind.set(kind, (byKind.get(kind) ?? 0) + metrics.spend);
      const term = cleanText(row[c.searchTerm]).toLowerCase();
      if (!term) continue;
      let entry = byTerm.get(term);
      if (!entry) {
        entry = { term, spend: 0, clicks: 0, orders: 0, total: 0 };
        byTerm.set(term, entry);
      }
      entry.spend += metrics.spend;
      entry.clicks += metrics.clicks;
      entry.orders += metrics.orders;
      entry.total += metrics.total;
    }
  }
  const minClicks = evidenceThreshold(totals.orders, totals.clicks);
  const zeroOrder = [...byTerm.values()].filter((t) => t.orders === 0 && t.spend > 0).sort((a, b) => b.spend - a.spend);
  const zeroSpend = zeroOrder.reduce((sum, t) => sum + t.spend, 0);
  const proven = minClicks > 0 ? zeroOrder.filter((t) => t.clicks >= minClicks) : [];

  let running = 0;
  let termsForHalf = 0;
  for (const term of zeroOrder) {
    if (running >= zeroSpend / 2) break;
    running += term.spend;
    termsForHalf += 1;
  }
  return {
    totals,
    termCount: byTerm.size,
    conversionRate: totals.clicks > 0 ? totals.orders / totals.clicks : 0,
    minClicks,
    zeroOrderCount: zeroOrder.length,
    zeroSpend,
    termsForHalf,
    provenCount: proven.length,
    provenSpend: proven.reduce((sum, t) => sum + t.spend, 0),
    proven,
    spendByKind: [...byKind.entries()].map(([kind, spend]) => ({ kind, spend })).sort((a, b) => b.spend - a.spend),
  };
}

// ---------- the whole audit ----------

function reportWindow(reports) {
  const firsts = reports.map((r) => r.first).filter(Boolean).sort();
  const lasts = reports.map((r) => r.last).filter(Boolean).sort();
  return firsts.length ? { first: firsts[0], last: lasts[lasts.length - 1] } : null;
}

const daysBetween = (first, last) => Math.round((Date.parse(last) - Date.parse(first)) / 86400000) + 1;

export function analyse(rawReports) {
  const reports = rawReports.map(summariseReport);
  const advertisedAll = reports.filter((r) => r.isAdvertised);
  const searchAll = reports.filter((r) => r.isSearchTerm);
  const checks = [];

  if (!advertisedAll.length) {
    throw new ReportError('A Search Term report alone cannot show direct ACOS per SKU. Add the Advertised Product report as well.');
  }

  const advertisedSet = dropDuplicates(advertisedAll);
  const searchSet = dropDuplicates(searchAll);
  for (const { report, match } of [...advertisedSet.dropped, ...searchSet.dropped]) {
    checks.push({ level: 'warn', title: 'Same export added twice',
      detail: `${report.fileName} has the same totals as ${match.fileName}, so it was left out. Adding it would have double-counted spend and sales.` });
  }

  const overlapping = advertisedSet.kept.some((a, i) => advertisedSet.kept.some((b, j) => j > i && windowsOverlap(a, b)));
  if (overlapping) {
    checks.push({ level: 'warn', title: 'Reports cover overlapping dates',
      detail: 'Two Advertised Product reports share some dates and were added together, so that activity may be counted twice. Use one report per period.' });
  }

  const { skus, totals } = aggregateSkus(advertisedSet.kept);
  const minClicks = evidenceThreshold(totals.orders, totals.clicks);
  const usedReports = [...new Set([...advertisedSet.kept, ...searchSet.kept])];

  const dates = reportWindow(advertisedSet.kept);
  if (dates) {
    checks.push({ level: 'pass', title: 'Date range found',
      detail: `Activity from ${dates.first} to ${dates.last} (${daysBetween(dates.first, dates.last)} days). Read every number on this page as covering that period.` });
  } else {
    checks.push({ level: 'info', title: 'No date range found', detail: 'This report has no readable dates, so check which period you downloaded.' });
  }

  const attributions = [...new Set(advertisedSet.kept.map((r) => r.attribution).filter(Boolean))];
  if (attributions.length > 1) {
    checks.push({ level: 'warn', title: 'Mixed attribution windows', detail: `These reports use ${attributions.join(' and ')} attribution, which makes ACOS less comparable.` });
  } else if (attributions.length) {
    checks.push({ level: 'info', title: 'Attribution window', detail: `${attributions[0]} attribution, read from the column headers.` });
  } else {
    checks.push({ level: 'info', title: 'Attribution window', detail: 'This export does not name an attribution window in its headers.' });
  }

  const currencies = [...new Set(usedReports.flatMap((r) => [...r.currencies]))];
  if (currencies.length > 1) {
    checks.push({ level: 'warn', title: 'More than one currency',
      detail: `This report mixes ${currencies.join(', ')}. Totals add different currencies together, so split it by marketplace first.` });
  }

  const residual = Math.abs(totals.total - totals.own - totals.halo);
  const reconciles = totals.total === 0 || residual / totals.total < 0.01;
  checks.push({ level: reconciles ? 'pass' : 'warn', title: 'Own + halo = total sales',
    detail: reconciles ? 'Advertised-product sales and other-product sales add up to total attributed sales.'
      : `Own and halo sales differ from total sales by ${(residual / totals.total * 100).toFixed(1)}%. Treat the halo share as approximate.` });

  const rowSplit = advertisedSet.kept.reduce((sum, r) => sum + r.spendOnRowsWithoutSales, 0);
  if (totals.spend > 0 && rowSplit / totals.spend > 0.5) {
    checks.push({ level: 'info', title: 'Cost and sales sit on separate rows',
      detail: `${Math.round(rowSplit / totals.spend * 100)}% of spend is on rows with no sales. Row-level ACOS would be wrong here, so everything is added up per SKU before dividing.` });
  }

  checks.push({ level: 'pass', title: 'Rates recalculated',
    detail: "ACOS is worked out from summed spend and sales. Amazon's row-level rate columns are never averaged, because that gives badly wrong results." });

  const skuSpend = skus.reduce((sum, s) => sum + s.spend, 0);
  if (totals.spend > 0 && (totals.spend - skuSpend) / totals.spend > 0.01) {
    checks.push({ level: 'warn', title: 'Some spend has no SKU',
      detail: `${((totals.spend - skuSpend) / totals.spend * 100).toFixed(1)}% of spend has no SKU or ASIN. It counts in the account totals but not in the SKU table.` });
  }

  const adProducts = [...new Set(advertisedSet.kept.flatMap((r) => [...r.adProducts]))];
  if (adProducts.length > 1) {
    checks.push({ level: 'info', title: 'Several ad types included', detail: `This export includes ${adProducts.join(', ')}.` });
  }

  return {
    files: reports.map((r) => ({ name: r.fileName, rows: r.rows.length, format: r.format })),
    currency: currencies[0] ?? null,
    totals,
    haloShare: totals.total > 0 ? totals.halo / totals.total : 0,
    reportedAcos: acos(totals.spend, totals.total),
    directAcos: acos(totals.spend, totals.own),
    skus,
    minClicks,
    searchTerms: searchSet.kept.length ? analyseSearchTerms(searchSet.kept) : null,
    window: dates,
    checks,
  };
}

// ---------- export ----------

const csvCell = (value) => {
  if (typeof value === 'number') return String(value);
  let text = String(value ?? '');
  // Text from a report must not run as a formula when the CSV is opened in a spreadsheet.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export function skusToCsv(skus, target, minClicks) {
  const header = ['SKU', 'ASIN', 'Group', 'Spend', 'Clicks', 'Orders', 'Total sales', 'Own sales', 'Halo sales', 'Reported ACOS %', 'Direct ACOS %', 'Advice'];
  const percent = (value) => (value === null ? '' : Number((value * 100).toFixed(2)));
  const lines = skus.map((s) => {
    const group = GROUPS[classify(s, target, minClicks)];
    return [s.sku, s.asin, group.label, Number(s.spend.toFixed(2)), s.clicks, s.orders, Number(s.total.toFixed(2)),
      Number(s.own.toFixed(2)), Number(s.halo.toFixed(2)), percent(s.reportedAcos), percent(s.directAcos), group.advice].map(csvCell).join(',');
  });
  return [header.join(','), ...lines].join('\r\n');
}
