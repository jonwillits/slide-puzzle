import { Puzzle } from './puzzle.js';
import { nextMove } from './solver.js';
import { burstConfetti } from './confetti.js';

/* ---------- DOM ---------- */
const $ = (id) => document.getElementById(id);
const el = {
  board: $('board'), overlay: $('overlay'), overlayTitle: $('overlayTitle'),
  overlayStats: $('overlayStats'), overlayBest: $('overlayBest'),
  playAgain: $('playAgainBtn'), admire: $('admireBtn'),
  imageSelect: $('imageSelect'), sizeSelect: $('sizeSelect'),
  folderBtn: $('folderBtn'), folderInput: $('folderInput'), folderNote: $('folderNote'),
  newGame: $('newGameBtn'), hint: $('hintBtn'),
  refToggle: $('refToggle'), numToggle: $('numToggle'),
  moves: $('movesStat'), time: $('timeStat'), hints: $('hintsStat'), best: $('bestStat'),
  referenceBox: $('referenceBox'), referenceImg: $('referenceImg'),
  status: $('status'), confetti: $('confetti'), barHint: $('barHint'),
};

// Safari decodes HEIC/HEIF (iPhone photos); other browsers simply report a load error.
const IMAGE_EXT = /\.(jpe?g|png|gif|webp|bmp|avif|svg|heic|heif)$/i;
// iPadOS Safari identifies as a Mac but has a touch screen; it has no folder picker.
const IS_IOS = /iP(hone|ad|od)/.test(navigator.platform)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  || /iPad|iPhone|iPod/.test(navigator.userAgent);
const IS_TOUCH = window.matchMedia('(pointer: coarse)').matches;
const CROP_SIZE = 1000;
const CHEERS = [
  '🎉 You did it!', '🤩 Puzzle solved!', '🏆 Brilliant!', '✨ Nailed it!',
  '🧠 Big brain move!', '🙌 Picture perfect!', '🚀 Unstoppable!',
];

/* ---------- Persistent settings & best scores ---------- */
const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); }
    catch { return fallback; }
  },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ } },
};
const settings = Object.assign(
  { size: 4, showReference: true, showNumbers: false, lastImage: null },
  store.get('slidePuzzle.settings', {}),
);
const saveSettings = () => store.set('slidePuzzle.settings', settings);
const bestScores = store.get('slidePuzzle.best', {});

/* ---------- Game state ---------- */
const state = {
  puzzle: null,
  images: [],          // { name, src, builtIn, file? }
  currentImage: null,  // entry from images
  imageData: null,     // square data URL
  tiles: [],           // tile elements indexed by tile id
  moves: 0,
  hintsUsed: 0,
  hintPos: null,       // board position currently highlighted
  hintCountedFor: null,// move count at which the current hint was granted
  startTime: null,
  elapsed: 0,
  timerId: null,
  solved: false,
  busy: false,
  stopConfetti: null,
};

/* ---------- Helpers ---------- */
const fmtTime = (ms) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const setStatus = (msg) => { el.status.textContent = msg || ''; };
const bestKey = () => `${state.currentImage?.name ?? '?'}|${state.puzzle.n}`;

function renderBest() {
  const b = bestScores[bestKey()];
  el.best.textContent = b
    ? `${b.moves} moves · ${fmtTime(b.time)} · ${b.hints} hint${b.hints === 1 ? '' : 's'}`
    : 'No solve yet';
}

/* ---------- Timer ---------- */
function startTimer() {
  if (state.timerId) return;
  state.startTime = performance.now() - state.elapsed;
  state.timerId = setInterval(() => {
    state.elapsed = performance.now() - state.startTime;
    el.time.textContent = fmtTime(state.elapsed);
  }, 250);
}
function stopTimer() {
  if (state.timerId) { clearInterval(state.timerId); state.timerId = null; }
  if (state.startTime !== null) state.elapsed = performance.now() - state.startTime;
  el.time.textContent = fmtTime(state.elapsed);
}

/* ---------- Image loading ---------- */
function loadSquareImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const m = Math.min(img.naturalWidth, img.naturalHeight);
      const out = Math.min(CROP_SIZE, m);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = out;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, (img.naturalWidth - m) / 2, (img.naturalHeight - m) / 2, m, m, 0, 0, out, out);
      resolve(canvas.toDataURL('image/jpeg', 0.92));
    };
    img.onerror = () => reject(new Error(`Could not load ${src}`));
    img.src = src;
  });
}

const sortNames = (names) =>
  [...new Set(names)].sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));

/** Pictures the game ships with, listed in images/builtin/manifest.json. */
async function loadBuiltInImages() {
  try {
    const res = await fetch('images/builtin/manifest.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(res.statusText);
    const names = await res.json();
    return sortNames(names.filter((n) => IMAGE_EXT.test(n)))
      .map((n) => ({ name: n, src: `images/builtin/${n}`, group: 'builtin' }));
  } catch (err) {
    console.warn('Built-in image list unavailable:', err);
    return [];
  }
}

/**
 * Your own pictures: whatever is in the game's images/ folder. Python's
 * http.server (and most simple static servers) answer a request for a folder
 * with an HTML page of links, so the folder lists itself and nothing has to be
 * edited when a photo is added. Falls back to images/manifest.json if present.
 */
async function loadGameFolderImages() {
  const entry = (n) => ({ name: n, src: `images/${n}`, group: 'game' });
  try {
    const res = await fetch('images/', { cache: 'no-cache' });
    if (res.ok && /text\/html/i.test(res.headers.get('content-type') || '')) {
      const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
      const names = [...doc.querySelectorAll('a[href]')]
        .map((a) => { try { return decodeURIComponent(a.getAttribute('href')); } catch { return ''; } })
        .filter((h) => h && !h.includes('/') && !h.startsWith('.') && IMAGE_EXT.test(h));
      if (names.length) return sortNames(names).map(entry);
    }
  } catch (err) {
    console.warn('Folder listing unavailable:', err);
  }
  try {
    const res = await fetch('images/manifest.json', { cache: 'no-cache' });
    if (res.ok) return sortNames((await res.json()).filter((n) => IMAGE_EXT.test(n))).map(entry);
  } catch { /* no manifest either */ }
  return [];
}

function imagesFromFolder(fileList) {
  const files = Array.from(fileList).filter((f) => {
    if (!IMAGE_EXT.test(f.name)) return false;
    const parts = (f.webkitRelativePath || f.name).split('/');
    return !parts.some((p) => p.startsWith('.')); // skip hidden files and folders
  });
  files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  return files.map((f) => ({ name: f.name, file: f, group: 'chosen' }));
}

function populateImageSelect(preferredName) {
  el.imageSelect.innerHTML = '';
  const chosen = state.images.filter((i) => i.group === 'chosen');
  const game = state.images.filter((i) => i.group === 'game');
  const builtIn = state.images.filter((i) => i.group === 'builtin');
  const addGroup = (label, list) => {
    if (!list.length) return;
    const g = document.createElement('optgroup');
    g.label = label;
    for (const img of list) {
      const o = document.createElement('option');
      o.value = img.name;
      o.textContent = img.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
      g.appendChild(o);
    }
    el.imageSelect.appendChild(g);
  };
  addGroup(IS_IOS ? 'Your picks' : 'Chosen folder', chosen);
  addGroup('Your pictures (images folder)', game);
  addGroup('Built-in', builtIn);
  const names = state.images.map((i) => i.name);
  const pick = names.includes(preferredName)
    ? preferredName
    : (chosen[0]?.name ?? game[0]?.name ?? builtIn[0]?.name ?? null);
  if (pick) el.imageSelect.value = pick;
  el.imageSelect.disabled = !state.images.length;
}

async function selectImage(name) {
  const entry = state.images.find((i) => i.name === name);
  if (!entry) return;
  state.busy = true;
  setStatus('Loading picture…');
  try {
    let src = entry.src, revoke = null;
    if (entry.file) { src = URL.createObjectURL(entry.file); revoke = src; }
    state.imageData = await loadSquareImage(src);
    if (revoke) URL.revokeObjectURL(revoke);
    state.currentImage = entry;
    settings.lastImage = name;
    saveSettings();
    el.referenceImg.src = state.imageData;
    setStatus('');
  } catch (err) {
    console.error(err);
    setStatus(`Couldn't load "${name}". Try another picture.`);
  } finally {
    state.busy = false;
  }
}

/* ---------- Board rendering ---------- */
function buildBoard() {
  const n = state.puzzle.n;
  el.board.style.setProperty('--n', n);
  el.board.innerHTML = '';
  state.tiles = [];
  for (let t = 0; t < n * n; t++) {
    const tile = document.createElement('div');
    tile.className = 'tile' + (t === state.puzzle.blankTile ? ' blank' : '');
    tile.dataset.tile = t;
    tile.setAttribute('role', 'gridcell');
    const face = document.createElement('div');
    face.className = 'tileFace';
    face.style.backgroundImage = `url("${state.imageData}")`;
    const r = Math.floor(t / n), c = t % n;
    face.style.backgroundPosition = `${(c / (n - 1)) * 100}% ${(r / (n - 1)) * 100}%`;
    const num = document.createElement('span');
    num.className = 'tileNum';
    num.textContent = t + 1;
    face.appendChild(num);
    tile.appendChild(face);
    tile.addEventListener('click', () => onTileClick(t));
    el.board.appendChild(tile);
    state.tiles.push(tile);
  }
  positionTiles();
}

function positionTiles() {
  const n = state.puzzle.n;
  state.puzzle.board.forEach((t, pos) => {
    const r = Math.floor(pos / n), c = pos % n;
    state.tiles[t].style.transform = `translate(${c * 100}%, ${r * 100}%)`;
    state.tiles[t].setAttribute('aria-label', t === state.puzzle.blankTile ? 'empty' : `tile ${t + 1}`);
  });
}

function clearHint() {
  if (state.hintPos === null) return;
  state.tiles.forEach((t) => t.classList.remove('hinted'));
  state.hintPos = null;
}

/* ---------- Game flow ---------- */
function newGame() {
  if (!state.imageData) return;
  stopTimer();
  if (state.stopConfetti) { state.stopConfetti(); state.stopConfetti = null; }
  const n = Number(el.sizeSelect.value);
  state.puzzle = new Puzzle(n);
  state.puzzle.scramble();
  state.moves = 0;
  state.hintsUsed = 0;
  state.hintPos = null;
  state.hintCountedFor = null;
  state.elapsed = 0;
  state.startTime = null;
  state.solved = false;
  el.moves.textContent = '0';
  el.hints.textContent = '0';
  el.time.textContent = '0:00';
  el.overlay.hidden = true;
  el.board.classList.remove('solved');
  el.hint.disabled = false;
  buildBoard();
  renderBest();
  setStatus('');
}

function afterMove(count) {
  if (count <= 0) return;
  if (state.moves === 0) startTimer();
  state.moves += count;
  el.moves.textContent = state.moves;
  clearHint();
  positionTiles();
  if (state.puzzle.isSolved()) onSolved();
}

function onTileClick(tile) {
  if (state.solved || state.busy) return;
  const pos = state.puzzle.board.indexOf(tile);
  afterMove(state.puzzle.slideLine(pos));
}

function slideByArrow(key) {
  const p = state.puzzle, n = p.n, b = p.blank;
  // The arrow is the direction the tile travels, so the tile comes from the opposite side of the blank.
  let pos = null;
  if (key === 'ArrowLeft' && p.col(b) < n - 1) pos = b + 1;
  if (key === 'ArrowRight' && p.col(b) > 0) pos = b - 1;
  if (key === 'ArrowUp' && p.row(b) < n - 1) pos = b + n;
  if (key === 'ArrowDown' && p.row(b) > 0) pos = b - n;
  if (pos !== null) afterMove(p.slide(pos) ? 1 : 0);
}

function showHint() {
  if (state.solved || state.busy || !state.puzzle) return;
  if (state.hintPos !== null) return; // same hint still showing; don't charge twice
  const pos = nextMove(state.puzzle.board, state.puzzle.n);
  if (pos === null) return;
  state.hintPos = pos;
  state.tiles[state.puzzle.board[pos]].classList.add('hinted');
  if (state.hintCountedFor !== state.moves) {
    state.hintsUsed++;
    state.hintCountedFor = state.moves;
    el.hints.textContent = state.hintsUsed;
  }
}

function onSolved() {
  state.solved = true;
  stopTimer();
  el.hint.disabled = true;
  el.board.classList.add('solved');
  clearHint();

  const key = bestKey();
  const prev = bestScores[key];
  const result = { moves: state.moves, time: Math.round(state.elapsed), hints: state.hintsUsed };
  const better = !prev || result.moves < prev.moves || (result.moves === prev.moves && result.time < prev.time);
  if (better) { bestScores[key] = result; store.set('slidePuzzle.best', bestScores); }
  renderBest();

  el.overlayTitle.textContent = CHEERS[Math.floor(Math.random() * CHEERS.length)];
  el.overlayStats.textContent =
    `${result.moves} moves · ${fmtTime(result.time)} · ${result.hints} hint${result.hints === 1 ? '' : 's'}`;
  el.overlayBest.textContent = better
    ? (prev ? '⭐ New personal best!' : (result.hints === 0 ? '⭐ Solved with no hints!' : '⭐ First solve recorded!'))
    : (result.hints === 0 ? 'No hints needed!' : '');

  state.stopConfetti = burstConfetti(el.confetti);
  setTimeout(() => { if (state.solved) el.overlay.hidden = false; }, 650);
}

/* ---------- Wiring ---------- */
el.folderBtn.addEventListener('click', () => el.folderInput.click());
el.folderInput.addEventListener('change', async () => {
  const fromFolder = imagesFromFolder(el.folderInput.files);
  const kept = state.images.filter((i) => i.group !== 'chosen');
  if (!fromFolder.length) {
    setStatus('No images found in that folder.');
    return;
  }
  state.images = [...fromFolder, ...kept];
  const folderName = (fromFolder[0].file.webkitRelativePath || '').split('/')[0];
  const plural = fromFolder.length === 1 ? '' : 's';
  el.folderNote.textContent = folderName
    ? `${fromFolder.length} picture${plural} from “${folderName}”.`
    : `${fromFolder.length} picture${plural} you picked.`;
  populateImageSelect(fromFolder[0].name);
  await selectImage(el.imageSelect.value);
  newGame();
  el.folderInput.value = '';
});

el.imageSelect.addEventListener('change', async () => {
  await selectImage(el.imageSelect.value);
  newGame();
});
el.sizeSelect.addEventListener('change', () => {
  settings.size = Number(el.sizeSelect.value);
  saveSettings();
  newGame();
});
el.newGame.addEventListener('click', newGame);
el.playAgain.addEventListener('click', newGame);
el.admire.addEventListener('click', () => { el.overlay.hidden = true; });
el.hint.addEventListener('click', showHint);

el.refToggle.addEventListener('change', () => {
  settings.showReference = el.refToggle.checked;
  el.referenceBox.hidden = !settings.showReference;
  saveSettings();
});
el.numToggle.addEventListener('change', () => {
  settings.showNumbers = el.numToggle.checked;
  el.board.classList.toggle('numbers', settings.showNumbers);
  saveSettings();
});

document.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return;
  if (!state.puzzle) return;
  if (e.key.startsWith('Arrow')) {
    e.preventDefault();
    if (!state.solved && !state.busy) slideByArrow(e.key);
  } else if (e.key === 'h' || e.key === 'H') {
    showHint();
  } else if (e.key === 'n' || e.key === 'N') {
    newGame();
  } else if (e.key === 'Enter' && state.solved) {
    newGame();
  }
});

/* ---------- Boot ---------- */
(async function init() {
  if (IS_IOS) {
    // No folder dialog on iPadOS: offer the Photos picker instead (multiple selection).
    el.folderInput.removeAttribute('webkitdirectory');
    el.folderInput.accept = 'image/*';
    el.folderBtn.textContent = 'Choose photos…';
    el.folderBtn.title = 'Pick photos from your library';
  }
  if (IS_TOUCH) el.barHint.textContent = 'Tap a tile to slide it';
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('Service worker not registered:', err));
  }

  el.sizeSelect.value = String(settings.size);
  el.refToggle.checked = settings.showReference;
  el.referenceBox.hidden = !settings.showReference;
  el.numToggle.checked = settings.showNumbers;
  el.board.classList.toggle('numbers', settings.showNumbers);

  const [game, builtIn] = await Promise.all([loadGameFolderImages(), loadBuiltInImages()]);
  state.images = [...game, ...builtIn];
  // Your own pictures come first; a remembered choice wins only if it is one of them
  // (or nothing of yours is there), so adding photos to images/ makes them the default.
  const remembered = state.images.find((i) => i.name === settings.lastImage);
  const preferred = remembered && (remembered.group === 'game' || !game.length) ? remembered.name : game[0]?.name;
  populateImageSelect(preferred);
  if (game.length) {
    el.folderNote.textContent = `${game.length} picture${game.length === 1 ? '' : 's'} in the game's images folder. Drop more in there, or choose another folder.`;
  } else {
    el.folderNote.textContent = IS_IOS
      ? 'Built-in pictures. Tap “Choose photos…” to use your own.'
      : "Add photos to the game's images folder, or choose a folder.";
  }
  if (!state.images.length) {
    setStatus('No pictures found. Serve this folder over http (see README), or use “Choose folder…”.');
    return;
  }
  await selectImage(el.imageSelect.value);
  newGame();
})();
