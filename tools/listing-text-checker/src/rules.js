// Limits, word lists and the sources behind them. Edit here; nothing else holds a rule.
// kind: "amazon" = stated on an Amazon page we read; "practice" = our own good-practice advice.
// verify: true = not confirmed on a first-party page for India, so the page says "check this".
export const DEFAULTS = { title: 75, highlights: 125, bullet: 256, description: 2000, backend: 200 };
export const CHECKED_ON = '1 December 2026';

export const BANNED_TITLE_CHARS = ['!', '$', '?', '_', '{', '}', '^', '¬', '¦'];

// Articles, prepositions and conjunctions: allowed to repeat in a title.
export const EXEMPT_WORDS = new Set((
  'a an the of and or nor but for in on at by to from with without into over under up as per via'
).split(' '));

export const RISKY_PHRASES = [
  'cures', 'cure', 'treats', 'guaranteed', 'best', 'no.1', 'no. 1', '#1', '100% safe',
  'fda approved', 'clinically proven', 'free shipping', 'sale'
];
