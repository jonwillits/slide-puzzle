// Hint solver.
//
// `nextMove(board, n)` returns the position of the tile that should slide into
// the blank next, or null when the board is already solved.
//
// 3×3: full A* search over the whole board (optimal next move).
// 4×4 and 5×5: the way a person solves it — finish the top row, then the next
// row, until two rows remain; then finish those two rows column by column from
// the left; then solve the last 2×2 block. Each stage is a small A* search that
// moves only the tiles belonging to that stage and refuses to disturb tiles
// already placed. The hint is the first move of the current stage's plan. It
// always makes progress but is not the globally shortest solution.

export function nextMove(board, n) {
  if (board.every((t, i) => t === i)) return null;
  if (n <= 3) {
    const path = solveOptimal(board, n);
    if (path && path.length) return path[0];
  }
  return stagedNextMove(board, n);
}

/* ---------- Generic A* with a binary heap ---------- */

class MinHeap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(item) {
    const a = this.a; a.push(item);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].f <= a[i].f) break;
      [a[p], a[i]] = [a[i], a[p]]; i = p;
    }
  }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < a.length && a[l].f < a[m].f) m = l;
        if (r < a.length && a[r].f < a[m].f) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]]; i = m;
      }
    }
    return top;
  }
}

/**
 * A* over abstract states. `expand(state)` yields `{ state, move }` pairs where
 * `move` is the board position whose tile slides into the blank. Returns the
 * list of moves from start to goal, or null if no path exists within `limit`
 * expansions.
 */
function astar({ start, key, isGoal, expand, h, limit = 400000 }) {
  const open = new MinHeap();
  const best = new Map(); // key -> g
  const startKey = key(start);
  open.push({ state: start, g: 0, f: h(start), moves: [] });
  best.set(startKey, 0);
  let expansions = 0;
  while (open.size) {
    const cur = open.pop();
    if (isGoal(cur.state)) return cur.moves;
    if (cur.g > best.get(key(cur.state))) continue; // stale entry
    if (++expansions > limit) return null;
    for (const { state, move } of expand(cur.state)) {
      const k = key(state), g = cur.g + 1;
      if (best.has(k) && best.get(k) <= g) continue;
      best.set(k, g);
      open.push({ state, g, f: g + h(state), moves: [...cur.moves, move] });
    }
  }
  return null;
}

function neighborsOf(pos, n) {
  const r = Math.floor(pos / n), c = pos % n, out = [];
  if (r > 0) out.push(pos - n);
  if (r < n - 1) out.push(pos + n);
  if (c > 0) out.push(pos - 1);
  if (c < n - 1) out.push(pos + 1);
  return out;
}

function manhattan(a, b, n) {
  return Math.abs(Math.floor(a / n) - Math.floor(b / n)) + Math.abs((a % n) - (b % n));
}

/* ---------- Optimal solver (small boards) ---------- */

export function solveOptimal(board, n) {
  const blankTile = n * n - 1;
  const h = (b) => {
    let d = 0;
    for (let i = 0; i < b.length; i++) if (b[i] !== blankTile) d += manhattan(i, b[i], n);
    return d;
  };
  return astar({
    start: board.slice(),
    key: (b) => b.join(','),
    isGoal: (b) => b.every((t, i) => t === i),
    h,
    expand: (b) => {
      const blank = b.indexOf(blankTile);
      return neighborsOf(blank, n).map((p) => {
        const nb = b.slice();
        [nb[blank], nb[p]] = [nb[p], nb[blank]];
        return { state: nb, move: p };
      });
    },
  });
}

/* ---------- Staged (human-style) solver ---------- */

/** The ordered list of stages; each stage is the list of tile ids it places. */
export function stages(n) {
  const home = (r, c) => r * n + c;
  const s = [];
  for (let r = 0; r <= n - 3; r++) {
    for (let c = 0; c <= n - 3; c++) s.push([home(r, c)]);
    s.push([home(r, n - 2), home(r, n - 1)]);
  }
  for (let c = 0; c <= n - 3; c++) s.push([home(n - 2, c), home(n - 1, c)]);
  s.push([home(n - 2, n - 2), home(n - 2, n - 1), home(n - 1, n - 2)]);
  return s;
}

export function stagedNextMove(board, n) {
  const blankTile = n * n - 1;
  const locked = new Set();
  for (const tiles of stages(n)) {
    const done = tiles.every((t) => board[t] === t);
    if (done) { tiles.forEach((t) => locked.add(t)); continue; }
    const moves = solveStage(board, n, tiles, locked, blankTile);
    if (moves && moves.length) return moves[0];
    // A stage search should never fail on a solvable board; fall back to any legal move.
    const blank = board.indexOf(blankTile);
    return neighborsOf(blank, n).find((p) => !locked.has(p)) ?? null;
  }
  return null;
}

/**
 * Plan the moves that bring every tile in `tiles` home without touching cells
 * in `locked`. State = positions of the stage's tiles followed by the blank's
 * position; all other tiles are "don't care".
 */
function solveStage(board, n, tiles, locked, blankTile) {
  const start = [...tiles.map((t) => board.indexOf(t)), board.indexOf(blankTile)];
  const k = tiles.length;
  return astar({
    start,
    key: (s) => s.join(','),
    isGoal: (s) => tiles.every((t, i) => s[i] === t),
    h: (s) => {
      let d = 0;
      for (let i = 0; i < k; i++) d += manhattan(s[i], tiles[i], n);
      return d;
    },
    expand: (s) => {
      const blank = s[k], out = [];
      for (const p of neighborsOf(blank, n)) {
        if (locked.has(p)) continue;
        const ns = s.slice();
        ns[k] = p;
        const idx = s.indexOf(p);
        if (idx !== -1 && idx < k) ns[idx] = blank;
        out.push({ state: ns, move: p });
      }
      return out;
    },
  });
}
