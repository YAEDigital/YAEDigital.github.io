// The checks. Pure functions: text in, a list of results out. No page, no network.
import { BANNED_TITLE_CHARS, EXEMPT_WORDS, RISKY_PHRASES } from './rules.js';

const WORD = /[\p{L}\p{N}][\p{L}\p{N}\p{M}'’-]*/gu;
const enc = new TextEncoder();

export const countChars = (s) => Array.from(s).length;   // letters, spaces and symbols, as people count them
export const countBytes = (s) => enc.encode(s).length;   // UTF-8 bytes (a Hindi letter is 3)
export const words = (s) => s.toLowerCase().match(WORD) || [];

// Words used at least `min` times, ignoring articles, prepositions and conjunctions.
export function repeats(text, min = 2) {
  const n = new Map();
  for (const w of words(text)) if (!EXEMPT_WORDS.has(w)) n.set(w, (n.get(w) || 0) + 1);
  return [...n].filter(([, c]) => c >= min).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const findPhrase = (text, phrase) =>
  new RegExp('(?<![\\p{L}\\p{N}])' + esc(phrase) + '(?![\\p{L}\\p{N}])', 'iu').test(text);

// Banned characters in the title, ignoring any that sit inside the brand name.
export function bannedChars(title, brand) {
  let rest = title;
  if (brand.trim()) rest = rest.replace(new RegExp(esc(brand.trim()), 'giu'), ' ');
  return BANNED_TITLE_CHARS.filter((c) => rest.includes(c));
}

const hasLower = (s) => /\p{Ll}/u.test(s);
const hasUpper = (s) => /\p{Lu}/u.test(s);
const letterCount = (s) => (s.match(/\p{L}/gu) || []).length;
const emoji = (s) => /\p{Extended_Pictographic}/u.test(s);

const r = (status, kind, msg, verify = false) => ({ status, kind, msg, verify });
const list = (pairs) => pairs.map(([w, c]) => `"${w}" ×${c}`).join(', ');

// input: { title, brand, highlights, bullets[5], description, backend, avoid, limits }
export function check(input) {
  const out = [];
  const L = input.limits;
  const title = input.title.trim();
  const brand = input.brand.trim();
  const bullets = input.bullets.map((x) => x.trim());
  const filled = bullets.filter(Boolean);
  const group = (name, items) => items.forEach((x) => out.push({ ...x, group: name }));

  // Title
  const t = [];
  if (title) {
    const n = countChars(title);
    t.push(n <= L.title
      ? r('pass', 'amazon', `Title is ${n} characters (limit ${L.title}, spaces included).`)
      : r('fail', 'amazon', `Title is ${n} characters, ${n - L.title} over the limit of ${L.title}. Shorten it, or move detail to Item Highlights.`));
    if (n > 75 && n <= 200 && L.title === 75) {
      t.push(r('warn', 'amazon', 'Amazon.in moved from a 200-character title to a 75-character item name from 27 July 2026. Older listings may still show the long form.', true));
    }
    const bad = bannedChars(title, brand);
    t.push(bad.length
      ? r('fail', 'amazon', `Not allowed in a title unless part of the brand name: ${bad.join(' ')}`)
      : r('pass', 'amazon', 'No banned characters (! $ ? _ { } ^ ¬ ¦) outside the brand name.'));
    const over = repeats(title, 3);
    t.push(over.length
      ? r('fail', 'amazon', `Used more than twice: ${list(over)}.`)
      : r('pass', 'amazon', 'No word is used more than twice (articles, prepositions and conjunctions are exempt).'));
    if (brand) {
      t.push(title.toLowerCase().startsWith(brand.toLowerCase())
        ? r('pass', 'practice', 'Title starts with the brand name.')
        : r('warn', 'practice', 'Title does not start with the brand name. Most sellers lead with it.'));
    }
    if (letterCount(title) >= 4 && !hasLower(title) && hasUpper(title)) t.push(r('warn', 'practice', 'Title is ALL CAPS. Normal capitals read better.'));
    if (/[\r\n]/.test(title)) t.push(r('warn', 'practice', 'Title has a line break. Use one line.'));
    if (emoji(title)) t.push(r('warn', 'practice', 'Title has an emoji. Remove it.'));
  }
  group('Title', t);

  // Item Highlights
  const h = input.highlights.trim();
  if (h) {
    const n = countChars(h);
    const hl = [n <= L.highlights
      ? r('pass', 'amazon', `Item Highlights is ${n} characters (limit ${L.highlights}).`)
      : r('fail', 'amazon', `Item Highlights is ${n} characters, ${n - L.highlights} over ${L.highlights}.`)];
    if (title && countChars(title) > 75) hl.push(r('warn', 'amazon', 'Amazon says Item Highlights can be used only when the item name is 75 characters or fewer.', true));
    group('Item Highlights', hl);
  }

  // Bullets
  const b = [];
  if (filled.length) {
    bullets.forEach((x, i) => {
      if (!x) return;
      const n = countChars(x), name = `Bullet ${i + 1}`;
      b.push(n <= L.bullet
        ? r('pass', 'amazon', `${name} is ${n} characters (limit ${L.bullet}).`, true)
        : r('fail', 'amazon', `${name} is ${n} characters, ${n - L.bullet} over ${L.bullet}.`, true));
      if (hasLower(x[0]) && !hasUpper(x[0])) b.push(r('warn', 'practice', `${name} starts with a small letter.`));
      if (/[.।]\s*$/u.test(x)) b.push(r('warn', 'practice', `${name} ends with a full stop. Most sellers leave it off.`));
      if (emoji(x)) b.push(r('warn', 'practice', `${name} has an emoji. Remove it.`));
    });
    const last = bullets.reduce((a, x, i) => (x ? i : a), -1);
    const gap = bullets.slice(0, last).findIndex((x) => !x);
    if (gap >= 0) b.push(r('warn', 'practice', `Bullet ${gap + 1} is empty but a later bullet is filled.`));
    const total = filled.reduce((s, x) => s + countChars(x), 0);
    b.push(total <= 1000
      ? r('pass', 'practice', `Bullets total ${total} characters (under 1,000).`, true)
      : r('warn', 'practice', `Bullets total ${total} characters. Some Amazon forum replies suggest keeping all bullets under 1,000.`, true));
    // The same word in 3 or more bullets looks like stuffing.
    const seen = new Map();
    for (const x of filled) {
      for (const w of new Set(words(x))) if (!EXEMPT_WORDS.has(w) && letterCount(w) >= 4) seen.set(w, (seen.get(w) || 0) + 1);
    }
    const stuffed = [...seen].filter(([, c]) => c >= 3).map(([w, c]) => `"${w}" in ${c} bullets`);
    b.push(stuffed.length
      ? r('warn', 'practice', `Same word in many bullets: ${stuffed.join(', ')}. Say it once, then add new detail.`)
      : r('pass', 'practice', 'No word is repeated across three or more bullets.'));
  }
  group('Bullets', b);

  // Description
  const d = input.description.trim();
  if (d) {
    const n = countChars(d);
    group('Description', [n <= L.description
      ? r('pass', 'practice', `Description is ${n} characters (limit ${L.description}).`, true)
      : r('fail', 'practice', `Description is ${n} characters, ${n - L.description} over ${L.description}.`, true)]);
  }

  // Backend search terms
  const k = input.backend.trim().replace(/\s+/g, ' ');
  if (k) {
    const bytes = countBytes(k);
    const kl = [bytes <= L.backend
      ? r('pass', 'amazon', `Search terms are ${bytes} bytes (limit ${L.backend}).`, true)
      : r('fail', 'amazon', `Search terms are ${bytes} bytes, ${bytes - L.backend} over ${L.backend}. Amazon may ignore the whole field.`, true)];
    const dup = repeats(k, 2);
    kl.push(dup.length
      ? r('warn', 'amazon', `Repeated words: ${list(dup)}. Amazon asks you not to repeat words.`)
      : r('pass', 'amazon', 'No repeated words.'));
    if (/[,;:|]/.test(k)) kl.push(r('warn', 'amazon', 'Has commas or other separators. Amazon says to separate words with spaces; punctuation is not needed.'));
    const inTitle = new Set(words(title + ' ' + brand));
    const same = [...new Set(words(k))].filter((w) => inTitle.has(w) && !EXEMPT_WORDS.has(w));
    kl.push(same.length
      ? r('warn', 'amazon', `Already in the title or brand, so wasted here: ${same.join(', ')}.`)
      : r('pass', 'amazon', 'None of these words repeat the title or brand.'));
    group('Backend search terms', kl);
  }

  // Risky words, across every field
  const fields = [['Title', title], ['Item Highlights', h], ...bullets.map((x, i) => [`Bullet ${i + 1}`, x]), ['Description', d], ['Search terms', k]];
  const mine = input.avoid.split(/[\n,]+/).map((x) => x.trim()).filter(Boolean);
  const hits = [];
  for (const [where, text] of fields) {
    if (!text) continue;
    for (const p of RISKY_PHRASES) if (findPhrase(text, p)) hits.push(`"${p}" in ${where}`);
    for (const p of mine) if (findPhrase(text, p)) hits.push(`"${p}" (your list) in ${where}`);
  }
  if (fields.some(([, x]) => x)) {
    group('Risky words', [hits.length
      ? r('warn', 'practice', `Found: ${hits.join('; ')}. Medical claims and words like "best", "No.1" or "guaranteed" can get a listing blocked. Remove them or be ready to prove them.`)
      : r('pass', 'practice', 'None of the risky words on our short list, or on yours, were found.')]);
  }
  return out;
}

// One row per filled field: characters, UTF-8 bytes, and whether it is over its limit.
export function counts(input) {
  const L = input.limits;
  const rows = [['Title', input.title, L.title, false], ['Item Highlights', input.highlights, L.highlights, false]];
  input.bullets.forEach((x, i) => rows.push([`Bullet ${i + 1}`, x, L.bullet, false]));
  rows.push(['Description', input.description, L.description, false], ['Search terms', input.backend, L.backend, true]);
  return rows.filter(([, x]) => x.trim()).map(([name, x, limit, byBytes]) => {
    const text = byBytes ? x.trim().replace(/\s+/g, ' ') : x.trim(), chars = countChars(text), bytes = countBytes(text);
    return { name, chars, bytes, limit, byBytes, over: (byBytes ? bytes : chars) > limit };
  });
}
