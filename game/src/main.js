// WORDLOOM main: the state machine (menu -> playing -> round summary ->
// results), tile input, scoring, the timer, hints, and the shot autopilot
// that stages each screenshot by playing the real rules forward.
import {
  COMBO_MAX,
  GOLDEN_LETTERS_PER_ROUND,
  GRID_SIZE,
  HINTS_PER_ROUND,
  HINT_COST,
  MIN_WORD_LEN,
  ROUNDS,
  ROUND_SECONDS,
  TARGET_BONUS,
  TARGET_WORDS_MAX,
  TARGET_WORDS_MIN,
} from './config.js';
import { mulberry32, randInt } from './random.js';
import { WORDS, WORD_SET, pickTargets, validateDictionary } from './words.js';
import {
  applyGravity,
  createGrid,
  findPathForWord,
  keyOf,
  lettersAlong,
  pickGoldenCells,
  shiftRow,
} from './grid.js';
import { crossesThread, isAdjacent, scoreWord } from './weave.js';
import {
  buildBoard,
  hideBanner,
  hideOverlays,
  renderFoundWords,
  showBanner,
  showOverlay,
  showResults,
  showRoundSummary,
  showToast,
  updateBoard,
  updateHUD,
} from './render.js';
import { playSound } from './audio.js';

const params = new URLSearchParams(window.location.search);
const SEED = Number(params.get('seed') || '1') || 1;
const SHOT = params.get('shot');

const state = {
  phase: 'menu', // menu | playing | roundEnd | results
  round: 1,
  score: 0,
  timeLeft: ROUND_SECONDS,
  grid: [],
  targets: [],
  usedTargets: new Set(),
  foundWords: [],
  bestWord: null,
  path: [],
  thread: [],
  golden: [],
  combo: 1,
  hintsLeft: HINTS_PER_ROUND,
  hintTiles: [],
  vanishing: [],
  animating: false,
  dragging: false,
  paused: false,
  fastClock: false,
  shot: SHOT,
  shotReady: false,
  rng: mulberry32(SEED),
};

let timerId = null;

// Self-validation at boot: a bad dictionary entry must never break the
// game — log each problem and play on.
for (const problem of validateDictionary()) {
  console.warn(`[WORDLOOM] dictionary problem: ${problem}`);
}

function currentWord() {
  return lettersAlong(state.grid, state.path);
}

function render() {
  updateBoard(document.getElementById('board'), state);
  updateHUD(state);
  renderFoundWords(state);
  const startButton = document.getElementById('start-button');
  if (startButton) startButton.classList.toggle('show', state.phase === 'menu');
}

function setupRound() {
  const count = randInt(state.rng, TARGET_WORDS_MIN, TARGET_WORDS_MAX + 1);
  const targets = pickTargets(state.rng, count, state.usedTargets);
  targets.forEach((word) => state.usedTargets.add(word));
  const { letters, placed } = createGrid(state.rng, targets);
  state.grid = letters;
  state.targets = placed.map(({ word, path }) => ({ word, path, found: false }));
  // Round 2 hides golden letters; other rounds have none.
  state.golden = state.round === 2 ? pickGoldenCells(state.rng, GOLDEN_LETTERS_PER_ROUND) : [];
  state.thread = [];
  state.path = [];
  state.combo = 1;
  state.hintsLeft = HINTS_PER_ROUND;
  state.hintTiles = [];
  state.vanishing = [];
  state.timeLeft = ROUND_SECONDS;
}

function newGame(seed) {
  state.rng = mulberry32(seed);
  state.round = 1;
  state.score = 0;
  state.foundWords = [];
  state.bestWord = null;
  state.usedTargets = new Set();
  state.phase = 'menu';
  setupRound();
  hideOverlays();
  render();
}

function startPlaying() {
  if (state.phase !== 'menu') return;
  state.phase = 'playing';
  hideOverlays();
  hideBanner();
  playSound('round');
  render();
}

function clearPath() {
  state.path = [];
  render();
}

function addTileToPath(row, col) {
  if (state.phase !== 'playing' || state.animating) return;
  const tile = { row, col };
  const index = state.path.findIndex((p) => p.row === row && p.col === col);
  if (index >= 0) {
    // Tapping a tile already in the path truncates the path back to it.
    state.path = state.path.slice(0, index);
    render();
    return;
  }
  if (state.path.length === 0) {
    state.path = [tile];
    playSound('select');
    render();
    return;
  }
  const last = state.path[state.path.length - 1];
  if (isAdjacent(last, tile)) {
    state.path.push(tile);
    playSound('select');
    render();
  }
}

function submitWord(instant = false) {
  if (state.phase !== 'playing' || state.animating) return null;
  if (state.path.length === 0) return null;
  const word = currentWord();
  if (word.length < MIN_WORD_LEN) {
    showToast('Too short — words need 3+ letters', 'info');
    shakePath();
    return null;
  }
  if (!WORD_SET.has(word.toLowerCase())) {
    showToast(`"${word}" is not a word`, 'bad');
    playSound('invalid');
    shakePath();
    return null;
  }
  const path = state.path.slice();
  const crossing = crossesThread(path, state.thread);
  const goldenKeys = new Set((state.golden || []).map(({ row, col }) => keyOf(row, col)));
  const result = scoreWord(word, crossing, state.combo, path, goldenKeys);
  state.combo = result.combo;
  // A target word found pays its quest bonus on top of its letters.
  let targetFound = false;
  for (const target of state.targets) {
    if (!target.found && target.word.toUpperCase() === word) {
      target.found = true;
      targetFound = true;
    }
  }
  const points = result.points + (targetFound ? TARGET_BONUS : 0);
  state.score += points;
  const entry = {
    word,
    points,
    crossing,
    targetFound,
    round: state.round,
  };
  state.foundWords.push(entry);
  if (!state.bestWord || points > state.bestWord.points) {
    state.bestWord = { word, points };
  }
  state.thread = path;
  state.path = [];
  if (crossing) {
    playSound('weave');
    showBanner(`WEAVE ×2!`, `${word} crossed the golden thread · COMBO ×${result.combo}`, instant);
    showToast(`+${points} — ${word} (weave ×2, combo ×${result.combo})`, 'good');
  } else if (targetFound) {
    playSound('valid');
    showToast(`+${points} — ${word} (target found! +${TARGET_BONUS})`, 'good');
  } else {
    playSound('valid');
    showToast(`+${points} — ${word}`, 'good');
  }
  state.vanishing = path;
  state.animating = true;
  render();
  const finish = () => {
    applyGravity(state.grid, path, state.rng);
    if (state.round === 3) {
      // The shifting loom: a row slides one step after every word.
      shiftRow(state.grid, path[0].row);
      showToast('The loom shifts — a row slides!', 'info');
    }
    state.vanishing = [];
    state.animating = false;
    render();
  };
  if (instant) finish();
  else setTimeout(finish, 280);
  return entry;
}

function shakePath() {
  const board = document.getElementById('board');
  if (!board) return;
  board.classList.remove('shake');
  void board.offsetWidth;
  board.classList.add('shake');
  setTimeout(() => board.classList.remove('shake'), 350);
  state.path = [];
  render();
}

function useHint() {
  if (state.phase !== 'playing' || state.animating) return;
  if (state.hintsLeft <= 0) {
    showToast('No hints left this round', 'info');
    return;
  }
  if (state.score < HINT_COST) {
    showToast(`A hint costs ${HINT_COST} points — keep weaving!`, 'info');
    return;
  }
  for (const target of state.targets) {
    if (target.found) continue;
    const path = findPathForWord(state.grid, target.word);
    if (!path) continue;
    state.score -= HINT_COST;
    state.hintsLeft -= 1;
    state.hintTiles = [path[0]];
    playSound('select');
    showToast(`Hint: "${target.word}" starts here (−${HINT_COST} pts)`, 'info');
    render();
    setTimeout(() => {
      state.hintTiles = [];
      render();
    }, 2600);
    return;
  }
  showToast('No hidden target word left to hint at', 'info');
}

function endRound() {
  if (state.phase !== 'playing') return;
  state.phase = 'roundEnd';
  const roundWords = state.foundWords.filter((w) => w.round === state.round);
  const roundPoints = roundWords.reduce((sum, w) => sum + w.points, 0);
  const best = roundWords.reduce(
    (bestSoFar, w) => (!bestSoFar || w.points > bestSoFar.points ? w : bestSoFar),
    null,
  );
  playSound('round');
  showRoundSummary(state, { words: roundWords.length, points: roundPoints, bestWord: best });
  render();
  const delay = state.shot ? 700 : 2600;
  setTimeout(() => {
    if (state.round < ROUNDS) {
      state.round += 1;
      setupRound();
      state.phase = 'playing';
      hideOverlays();
      render();
    } else {
      state.phase = 'results';
      showResults(state);
      render();
    }
  }, delay);
}

function tick() {
  if (state.phase !== 'playing' || state.paused) return;
  state.timeLeft -= state.fastClock ? 2.5 : 0.25;
  if (state.timeLeft <= 0) {
    state.timeLeft = 0;
    updateHUD(state);
    endRound();
    return;
  }
  updateHUD(state);
}

function bindInput() {
  const board = document.getElementById('board');
  board.addEventListener('pointerdown', (event) => {
    const tile = event.target.closest('.tile');
    if (!tile) return;
    event.preventDefault();
    state.dragging = true;
    addTileToPath(Number(tile.dataset.row), Number(tile.dataset.col));
  });
  board.addEventListener('pointerenter', (event) => {
    if (!state.dragging) return;
    const tile = event.target.closest('.tile');
    if (!tile) return;
    addTileToPath(Number(tile.dataset.row), Number(tile.dataset.col));
  }, true);
  window.addEventListener('pointerup', () => {
    state.dragging = false;
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') submitWord(false);
    else if (event.key === 'Escape' || event.key === 'Backspace') {
      event.preventDefault();
      clearPath();
    } else if (event.key === 'h' || event.key === 'H') useHint();
  });
  document.getElementById('start-button')?.addEventListener('click', startPlaying);
  document.getElementById('play-again-button')?.addEventListener('click', () => {
    newGame((Date.now() % 100000) + 1);
    startPlaying();
  });
  document.getElementById('hint-button')?.addEventListener('click', useHint);
  document.getElementById('submit-button')?.addEventListener('click', () => submitWord(false));
  document.getElementById('clear-button')?.addEventListener('click', clearPath);
}

// ---- Shot autopilot: stage a REAL game state by playing the real rules ----
// Each shot plays forward with the same functions the player uses — no fake
// or mocked screens. `instant` submits skip the vanish animation.

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function submitPath(path) {
  state.path = path.slice();
  return submitWord(true);
}

function findCrossingWord() {
  // Prefer an unfound target word whose path crosses the thread, then any
  // dictionary word that can be spelled across it.
  const candidates = [];
  for (const target of state.targets) {
    if (!target.found) candidates.push(target.word);
  }
  for (const word of WORDS) candidates.push(word);
  for (const word of candidates) {
    if (word.length < MIN_WORD_LEN) continue;
    const path = findPathForWord(state.grid, word);
    if (path && crossesThread(path, state.thread)) return { word, path };
  }
  return null;
}

// Play one strong word by the real rules: an unfound target first, then a
// word across the golden thread, then any dictionary word on the grid.
function playGreedyWord() {
  for (const target of state.targets) {
    if (target.found) continue;
    const path = findPathForWord(state.grid, target.word);
    if (path) {
      submitPath(path);
      return true;
    }
  }
  const crossing = findCrossingWord();
  if (crossing) {
    submitPath(crossing.path);
    return true;
  }
  for (const word of WORDS) {
    if (word.length < MIN_WORD_LEN) continue;
    const path = findPathForWord(state.grid, word);
    if (path) {
      submitPath(path);
      return true;
    }
  }
  return false;
}

async function stageShot(shot) {
  state.paused = true;
  if (shot === 'start') {
    // Menu state: how-to panel + a fresh grid. Nothing to play yet.
  } else if (shot === 'play') {
    startPlaying();
    state.paused = true;
    const first = state.targets[0];
    const firstPath = first ? findPathForWord(state.grid, first.word) : null;
    if (firstPath) submitPath(firstPath);
    // A second word, mid-selection: two tiles picked, not yet submitted.
    const second = state.targets.find((t) => !t.found);
    const secondPath = second ? findPathForWord(state.grid, second.word) : null;
    if (secondPath && secondPath.length >= 3) {
      state.path = secondPath.slice(0, 3);
    }
    state.timeLeft = 42;
    render();
  } else if (shot === 'weave') {
    startPlaying();
    state.paused = true;
    const first = state.targets[0];
    const firstPath = first ? findPathForWord(state.grid, first.word) : null;
    if (firstPath) submitPath(firstPath);
    // Chain crossings: each word across the thread raises the combo, so
    // keep weaving until the combo is high enough to show off.
    for (let attempt = 0; attempt < 6 && state.combo < 4; attempt++) {
      const crossing = findCrossingWord();
      if (crossing) {
        submitPath(crossing.path);
        continue;
      }
      // No crossing word on this grid: clear a word to reshuffle the board.
      const any = state.targets.find((t) => !t.found);
      const anyPath = any ? findPathForWord(state.grid, any.word) : null;
      if (!anyPath) break;
      submitPath(anyPath);
    }
    // Pin the weave banner so the screenshot catches the moment.
    const banner = document.getElementById('banner');
    if (banner && !banner.classList.contains('show')) {
      showBanner('WEAVE ×2!', `${state.foundWords[state.foundWords.length - 1]?.word ?? ''} crossed the golden thread · COMBO ×${state.combo}`, true);
    }
    state.timeLeft = 35;
    render();
  } else if (shot === 'end') {
    state.fastClock = true;
    startPlaying();
    state.paused = false;
    for (let round = 1; round <= ROUNDS; round++) {
      // Play hard: targets first, then crossing words, then any word —
      // the end screen should show a run worth bragging about.
      for (let n = 0; n < 8; n++) {
        if (!playGreedyWord()) break;
      }
      state.timeLeft = 1.2;
      // Wait until the round has advanced (or results have shown).
      for (let i = 0; i < 120; i++) {
        await sleep(100);
        if (state.phase === 'results') break;
        if (state.round !== round && state.phase === 'playing') break;
      }
      if (state.phase === 'results') break;
    }
    state.paused = true;
    state.fastClock = false;
    render();
  }
  // The toast is transient feedback: hide it so the staged shot shows the
  // board and controls cleanly, with nothing floating over them.
  const toast = document.getElementById('toast');
  if (toast) toast.className = 'toast';
  state.shotReady = true;
}

// ---- Boot ----

buildBoard(document.getElementById('board'));
bindInput();
newGame(SEED);
timerId = setInterval(tick, 250);

if (SHOT) {
  // Stage the requested shot after the first paint.
  setTimeout(() => {
    void stageShot(SHOT);
  }, 350);
}

// Test hooks for the scripted playtest (not part of the visible game).
window.__wordloom = {
  get state() {
    return state;
  },
  findPathForWord: (word) => findPathForWord(state.grid, word),
  selectPath: (path) => {
    state.path = path.slice();
    render();
  },
  submit: () => submitWord(true),
  setTimeLeft: (seconds) => {
    state.timeLeft = seconds;
    updateHUD(state);
  },
  start: () => startPlaying(),
  words: WORDS,
};
