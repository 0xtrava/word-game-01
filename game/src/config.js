// WORDLOOM tuning constants — one place for every number the game balances on.
export const GRID_SIZE = 5;
export const ROUNDS = 3;
export const ROUND_SECONDS = 60;
export const MIN_WORD_LEN = 3;
export const MAX_WORD_LEN = 7;

// How many hidden target words are seeded onto the grid at the start of a round.
export const TARGET_WORDS_MIN = 3;
export const TARGET_WORDS_MAX = 4;

// Finding a target word (a quest) pays a flat bonus on top of its letters.
export const TARGET_BONUS = 25;

// Round 2 twist: this many tiles are golden — a golden letter scores double.
export const GOLDEN_LETTERS_PER_ROUND = 3;

// Each round twists the loom. Round 1 is a plain weave, round 2 hides
// golden letters, round 3 shifts a row after every accepted word.
export const ROUND_TWISTS = {
  1: 'plain weave',
  2: '★ golden letters score double',
  3: 'shifting loom — a row slides after every word',
};

// Scrabble-style letter values: common letters are cheap, rare letters pay.
export const LETTER_VALUES = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8, K: 5, L: 1,
  M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1, U: 1, V: 4, W: 4, X: 8,
  Y: 4, Z: 10,
};

// Extra points for each letter past the third: a 6-letter word earns +6.
export const LENGTH_BONUS_PER_EXTRA = 2;

// The WEAVE twist: a word that crosses the golden thread scores x2, and the
// combo climbs (x2, x3, x4...) while the player keeps crossing. A word that
// misses the thread resets the combo to x1.
export const WEAVE_MULTIPLIER = 2;
export const COMBO_MAX = 5;

// Hint: highlight the first tile of an unfound target word.
export const HINT_COST = 15;
export const HINTS_PER_ROUND = 3;

// Frequency-weighted filler letters (rough English letter frequency).
export const FILLER_LETTERS =
  'EEEEEEEEEEEE' + 'AAAAAAA' + 'IIIIII' + 'OOOOOO' + 'NNNNN' + 'RRRRR' +
  'TTTTTT' + 'LLLL' + 'SSSS' + 'UUU' + 'DDDD' + 'GGG' + 'BB' + 'CC' +
  'MM' + 'PP' + 'FF' + 'HH' + 'VV' + 'WW' + 'YY' + 'K' + 'J' + 'X' + 'Q' + 'Z';

// Rank titles for the results screen.
export const RANKS = [
  { min: 1500, title: 'Grand Lexicographer' },
  { min: 1000, title: 'Loom Master' },
  { min: 500, title: 'Word Weaver' },
  { min: 0, title: 'Threadling' },
];

export function rankTitleFor(score) {
  for (const rank of RANKS) {
    if (score >= rank.min) return rank.title;
  }
  return 'Threadling';
}
