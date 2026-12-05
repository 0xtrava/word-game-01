// WORDLOOM's twist — the WEAVE. The path of the last accepted word stays
// glowing on the grid as a golden thread. A word that uses any tile position
// on that thread scores a WEAVE bonus x2 and the combo climbs (x2, x3, x4...).
// A word that misses the thread resets the combo to x1, and its path becomes
// the new thread.
import {
  COMBO_MAX,
  LENGTH_BONUS_PER_EXTRA,
  LETTER_VALUES,
  MIN_WORD_LEN,
  WEAVE_MULTIPLIER,
} from './config.js';
import { keyOf } from './grid.js';

export function isAdjacent(a, b) {
  if (a.row === b.row && a.col === b.col) return false;
  return Math.abs(a.row - b.row) <= 1 && Math.abs(a.col - b.col) <= 1;
}

// Does this path use any position on the golden thread?
export function crossesThread(path, thread) {
  if (thread.length === 0) return false;
  const threadKeys = new Set(thread.map(({ row, col }) => keyOf(row, col)));
  return path.some(({ row, col }) => threadKeys.has(keyOf(row, col)));
}

// Score a word. `combo` is the combo before this word; `path` is the tile
// path it was spelled on and `goldenKeys` the set of golden tile positions
// (round 2) — a golden letter scores double.
export function scoreWord(word, crossing, combo, path = [], goldenKeys = new Set()) {
  const upper = word.toUpperCase();
  let base = 0;
  for (let i = 0; i < upper.length; i++) {
    const value = LETTER_VALUES[upper[i]] ?? 1;
    const tile = path[i];
    const golden = tile && goldenKeys.has(keyOf(tile.row, tile.col));
    base += golden ? value * 2 : value;
  }
  base += Math.max(0, upper.length - MIN_WORD_LEN) * LENGTH_BONUS_PER_EXTRA;
  if (!crossing) {
    return { points: base, base, crossing: false, combo: 1 };
  }
  const nextCombo = Math.min(combo + 1, COMBO_MAX);
  return {
    points: base * WEAVE_MULTIPLIER * nextCombo,
    base,
    crossing: true,
    combo: nextCombo,
  };
}
