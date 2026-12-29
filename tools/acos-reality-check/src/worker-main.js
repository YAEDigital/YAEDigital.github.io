// Runs in a blob worker that already loaded XLSX and Papa, and keeps large files off the main thread.
import { ReportError, analyse, findHeaderRow, readReport } from './engine.js';

/* global XLSX, Papa */
let reports = [];

const textFile = (name) => /\.(csv|tsv|txt)$/i.test(name);

async function fileRows(file) {
  if (textFile(file.name)) {
    const content = (await file.text()).replace(/^﻿/, '');
    return Papa.parse(content, { skipEmptyLines: true }).data;
  }
  const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', dense: true });
  // Use the sheet that holds the report, since template workbooks can have others first.
  let first = null;
  for (const name of workbook.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[name], { header: 1, raw: true, defval: null });
    first ??= rows;
    if (findHeaderRow(rows) !== -1) return rows;
  }
  return first ?? [];
}

self.onmessage = async ({ data }) => {
  if (data.type === 'reset') {
    reports = [];
    return;
  }
  const errors = [];
  for (const file of data.files) {
    self.postMessage({ type: 'progress', message: `Reading ${file.name}` });
    try {
      const report = readReport(await fileRows(file), file.name);
      reports = reports.filter((existing) => existing.fileName !== report.fileName);
      reports.push(report);
    } catch (error) {
      errors.push(error instanceof ReportError ? error.message
        : `${file.name} could not be opened. Save it again as .csv or .xlsx and try once more.`);
    }
  }
  if (!reports.length) {
    self.postMessage({ type: 'failed', errors });
    return;
  }
  try {
    self.postMessage({ type: 'done', analysis: analyse(reports), errors });
  } catch (error) {
    errors.push(error instanceof ReportError ? error.message : 'These reports could not be analysed.');
    self.postMessage({ type: 'failed', errors });
  }
};

self.postMessage({ type: 'ready' });
