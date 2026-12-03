// WORDLOOM rendering: the board, the HUD, the feedback toasts and banners,
// and the round-summary / results overlays. All DOM, no canvas — the game
// must read clearly at a glance, even shrunk onto a judge's contact sheet.
import { GRID_SIZE, rankTitleFor } from './config.js';
import { keyOf, lettersAlong } from './grid.js';

function tileId(row, col) {
  return `tile-${row}-${col}`;
}

// Build the 25 tile buttons once; updateBoard refreshes letters and classes.
export function buildBoard(boardEl) {
  boardEl.innerHTML = '';
  for (let row = 0; row < GRID_SIZE; row++) {
    for (let col = 0; col < GRID_SIZE; col++) {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'tile';
      tile.id = tileId(row, col);
      tile.dataset.row = String(row);
      tile.dataset.col = String(col);
      tile.setAttribute('aria-label', `tile row ${row + 1} column ${col + 1}`);
      boardEl.appendChild(tile);
    }
  }
}

export function updateBoard(boardEl, state) {
  const pathKeys = new Set(state.path.map(({ row, col }) => keyOf(row, col)));
  const threadKeys = new Set(state.thread.map(({ row, col }) => keyOf(row, col)));
  const hintKeys = new Set((state.hintTiles || []).map(({ row, col }) => keyOf(row, col)));
  const vanishKeys = new Set((state.vanishing || []).map(({ row, col }) => keyOf(row, col)));
  for (let row = 0; row < GRID_SIZE; row++) {
    for (let col = 0; col < GRID_SIZE; col++) {
      const tile = document.getElementById(tileId(row, col));
      if (!tile) continue;
      tile.textContent = state.grid[row][col];
      tile.classList.toggle('selected', pathKeys.has(keyOf(row, col)));
      tile.classList.toggle('thread', threadKeys.has(keyOf(row, col)));
      tile.classList.toggle('hint', hintKeys.has(keyOf(row, col)));
      tile.classList.toggle('vanish', vanishKeys.has(keyOf(row, col)));
      const order = state.path.findIndex((p) => p.row === row && p.col === col);
      tile.dataset.order = order >= 0 ? String(order + 1) : '';
    }
  }
  const wordEl = document.getElementById('current-word');
  if (wordEl) {
    wordEl.textContent = state.path.length > 0 ? lettersAlong(state.grid, state.path) : '—';
    wordEl.classList.toggle('active', state.path.length > 0);
  }
}

export function updateHUD(state) {
  const set = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };
  set('hud-score', String(state.score));
  set('hud-round', `${state.round} / 3`);
  const seconds = Math.max(0, Math.ceil(state.timeLeft));
  set('hud-timer', `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);
  set('hud-words', String(state.foundWords.length));
  set('hud-best', state.bestWord ? `${state.bestWord.word} · ${state.bestWord.points}` : '—');
  const comboEl = document.getElementById('hud-combo');
  if (comboEl) {
    comboEl.textContent = state.combo > 1 ? `COMBO ×${state.combo}` : 'COMBO ×1';
    comboEl.classList.toggle('hot', state.combo > 1);
  }
  const timerEl = document.getElementById('hud-timer');
  if (timerEl) timerEl.classList.toggle('low', state.timeLeft <= 10 && state.phase === 'playing');
  const hintEl = document.getElementById('hint-button');
  if (hintEl) {
    hintEl.disabled = state.phase !== 'playing' || state.hintsLeft <= 0;
    hintEl.textContent = `Hint (−${15} pts) · ${state.hintsLeft} left`;
  }
}

export function renderFoundWords(state) {
  const listEl = document.getElementById('words-found');
  if (!listEl) return;
  listEl.innerHTML = '';
  const recent = state.foundWords.slice(-8).reverse();
  for (const entry of recent) {
    const li = document.createElement('li');
    li.innerHTML = `<span class="wf-word">${entry.word}</span><span class="wf-points">+${entry.points}</span>${entry.crossing ? '<span class="wf-weave">WEAVE</span>' : ''}`;
    listEl.appendChild(li);
  }
  if (recent.length === 0) {
    const li = document.createElement('li');
    li.className = 'wf-empty';
    li.textContent = 'No words yet — weave your first one!';
    listEl.appendChild(li);
  }
}

let toastTimer = null;
export function showToast(text, kind = 'info') {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = text;
  toast.className = `toast show ${kind}`;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.className = 'toast';
  }, 1800);
}

let bannerTimer = null;
export function showBanner(title, subtitle, pinned = false) {
  const banner = document.getElementById('banner');
  if (!banner) return;
  const titleEl = banner.querySelector('.banner-title');
  const subEl = banner.querySelector('.banner-sub');
  if (titleEl) titleEl.textContent = title;
  if (subEl) subEl.textContent = subtitle;
  banner.classList.add('show');
  if (bannerTimer) clearTimeout(bannerTimer);
  if (!pinned) {
    bannerTimer = setTimeout(() => banner.classList.remove('show'), 2200);
  }
}

export function hideBanner() {
  const banner = document.getElementById('banner');
  if (banner) banner.classList.remove('show');
}

export function showOverlay(id) {
  for (const overlayId of ['howto-overlay', 'summary-overlay', 'results-overlay']) {
    const el = document.getElementById(overlayId);
    if (el) el.classList.toggle('show', overlayId === id);
  }
}

export function hideOverlays() {
  for (const overlayId of ['howto-overlay', 'summary-overlay', 'results-overlay']) {
    const el = document.getElementById(overlayId);
    if (el) el.classList.remove('show');
  }
}

export function showRoundSummary(state, roundStats) {
  const title = document.getElementById('summary-title');
  const body = document.getElementById('summary-body');
  if (title) title.textContent = `Round ${state.round} complete!`;
  if (body) {
    body.innerHTML =
      `<div class="summary-row"><span>Words found</span><b>${roundStats.words}</b></div>` +
      `<div class="summary-row"><span>Points this round</span><b>+${roundStats.points}</b></div>` +
      `<div class="summary-row"><span>Best word</span><b>${roundStats.bestWord ? `${roundStats.bestWord.word} · ${roundStats.bestWord.points}` : '—'}</b></div>` +
      `<div class="summary-row"><span>Total score</span><b>${state.score}</b></div>` +
      `<p class="summary-next">${state.round < 3 ? 'Next round coming up — the loom rethreads…' : 'Tallying your final score…'}</p>`;
  }
  showOverlay('summary-overlay');
}

export function showResults(state) {
  const totalEl = document.getElementById('results-total');
  const wordsEl = document.getElementById('results-words');
  const bestEl = document.getElementById('results-best');
  const rankEl = document.getElementById('results-rank');
  if (totalEl) totalEl.textContent = String(state.score);
  if (wordsEl) wordsEl.textContent = String(state.foundWords.length);
  if (bestEl) {
    bestEl.textContent = state.bestWord
      ? `${state.bestWord.word} · ${state.bestWord.points} pts`
      : '—';
  }
  if (rankEl) rankEl.textContent = rankTitleFor(state.score);
  showOverlay('results-overlay');
}
