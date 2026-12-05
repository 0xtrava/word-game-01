// WORDLOOM grid: seed the round's hidden target words onto the board first
// (so there is always something real to find), fill the rest with
// frequency-weighted letters, and drop fresh letters in after words vanish.
import { FILLER_LETTERS, GRID_SIZE } from './config.js';
import { pickOne, randInt } from './random.js';

export const DIRECTIONS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], [0, 1],
  [1, -1], [1, 0], [1, 1],
];

export function inBounds(row, col) {
  return row >= 0 && row < GRID_SIZE && col >= 0 && col < GRID_SIZE;
}

export function keyOf(row, col) {
  return `${row},${col}`;
}

// A random walk of `length` steps over free cells; null when it gets stuck.
function randomPath(rng, length, taken) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const path = [];
    const used = new Set(taken);
    let row = randInt(rng, 0, GRID_SIZE);
    let col = randInt(rng, 0, GRID_SIZE);
    if (used.has(keyOf(row, col))) continue;
    path.push({ row, col });
    used.add(keyOf(row, col));
    let stuck = false;
    while (path.length < length) {
      const options = [];
      for (const [dr, dc] of DIRECTIONS) {
        const nr = row + dr;
        const nc = col + dc;
        if (inBounds(nr, nc) && !used.has(keyOf(nr, nc))) options.push([nr, nc]);
      }
      if (options.length === 0) {
        stuck = true;
        break;
      }
      [row, col] = pickOne(rng, options);
      path.push({ row, col });
      used.add(keyOf(row, col));
    }
    if (!stuck) return path;
  }
  return null;
}

function randomLetter(rng) {
  return FILLER_LETTERS[Math.floor(rng() * FILLER_LETTERS.length)];
}

// Build a fresh grid for a round: target words placed on random paths first,
// every other cell a frequency-weighted random letter.
export function createGrid(rng, targetWords) {
  for (let retry = 0; retry < 40; retry++) {
    const letters = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null));
    const taken = new Set();
    const placed = [];
    let ok = true;
    for (const word of targetWords) {
      const path = randomPath(rng, word.length, taken);
      if (!path) {
        ok = false;
        break;
      }
      path.forEach(({ row, col }, i) => {
        letters[row][col] = word[i].toUpperCase();
        taken.add(keyOf(row, col));
      });
      placed.push({ word, path });
    }
    if (!ok) continue;
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (letters[r][c] === null) letters[r][c] = randomLetter(rng);
      }
    }
    return { letters, placed };
  }
  // Extremely unlikely fallback: fill everything at random.
  const letters = Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => randomLetter(rng)),
  );
  return { letters, placed: [] };
}

// Letters along a path, as one string.
export function lettersAlong(letters, path) {
  return path.map(({ row, col }) => letters[row][col]).join('');
}

// Depth-first search for a path spelling `word` on the current grid.
// Used by the hint button and the shot autopilot. Returns a path or null.
export function findPathForWord(letters, word) {
  const upper = word.toUpperCase();
  const path = [];
  const used = new Set();
  function dfs(row, col, index) {
    if (letters[row][col] !== upper[index]) return false;
    path.push({ row, col });
    used.add(keyOf(row, col));
    if (index === upper.length - 1) return true;
    for (const [dr, dc] of DIRECTIONS) {
      const nr = row + dr;
      const nc = col + dc;
      if (inBounds(nr, nc) && !used.has(keyOf(nr, nc)) && dfs(nr, nc, index + 1)) return true;
    }
    path.pop();
    used.delete(keyOf(row, col));
    return false;
  }
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (dfs(r, c, 0)) return path;
    }
  }
  return null;
}

// Slide one row of the loom one step to the left, wrapping around: the
// round-3 twist that makes the grid genuinely shift after every word.
export function shiftRow(letters, row) {
  const r = letters[row];
  if (!r) return;
  const first = r[0];
  for (let c = 0; c < r.length - 1; c++) r[c] = r[c + 1];
  r[r.length - 1] = first;
}

// Pick `count` distinct random cells for the round's golden letters.
export function pickGoldenCells(rng, count) {
  const cells = [];
  const used = new Set();
  let guard = 0;
  while (cells.length < count && guard < 200) {
    guard++;
    const row = Math.floor(rng() * GRID_SIZE);
    const col = Math.floor(rng() * GRID_SIZE);
    const key = keyOf(row, col);
    if (used.has(key)) continue;
    used.add(key);
    cells.push({ row, col });
  }
  return cells;
}

// Gravity: remove the cells in `removed`, let letters above fall, and drop
// fresh letters in from the top. Mutates `letters` in place.
export function applyGravity(letters, removed, rng) {
  const removedKeys = new Set(removed.map(({ row, col }) => keyOf(row, col)));
  for (let col = 0; col < GRID_SIZE; col++) {
    const kept = [];
    for (let row = GRID_SIZE - 1; row >= 0; row--) {
      if (!removedKeys.has(keyOf(row, col))) kept.push(letters[row][col]);
    }
    let row = GRID_SIZE - 1;
    for (const letter of kept) {
      letters[row][col] = letter;
      row--;
    }
    while (row >= 0) {
      letters[row][col] = randomLetter(rng);
      row--;
    }
  }
}
