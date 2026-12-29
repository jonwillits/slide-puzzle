// Board model for an n×n sliding puzzle.
//
// `board[pos] = tile`. Tile ids equal their home position, so the puzzle is
// solved when board[i] === i for all i. The blank is tile n*n-1 (bottom-right
// when solved).

export class Puzzle {
  constructor(n) {
    this.n = n;
    this.board = Array.from({ length: n * n }, (_, i) => i);
  }

  get size() { return this.n * this.n; }
  get blankTile() { return this.size - 1; }
  get blank() { return this.board.indexOf(this.blankTile); }

  row(pos) { return Math.floor(pos / this.n); }
  col(pos) { return pos % this.n; }

  isSolved() { return this.board.every((t, i) => t === i); }

  /** Positions orthogonally adjacent to `pos`. */
  neighbors(pos) {
    const n = this.n, r = this.row(pos), c = this.col(pos), out = [];
    if (r > 0) out.push(pos - n);
    if (r < n - 1) out.push(pos + n);
    if (c > 0) out.push(pos - 1);
    if (c < n - 1) out.push(pos + 1);
    return out;
  }

  /** Can the tile at `pos` slide into the blank in one move? */
  canSlide(pos) {
    return this.neighbors(this.blank).includes(pos);
  }

  /** Slide the single tile at `pos` into the blank. Returns true if it moved. */
  slide(pos) {
    if (!this.canSlide(pos)) return false;
    const b = this.blank;
    [this.board[b], this.board[pos]] = [this.board[pos], this.board[b]];
    return true;
  }

  /**
   * Slide every tile between `pos` and the blank (same row or column) one step
   * toward the blank, the way a physical puzzle lets you push a whole run.
   * Returns the number of tiles moved (0 if `pos` is not in line with the blank).
   */
  slideLine(pos) {
    const b = this.blank;
    if (pos === b) return 0;
    const sameRow = this.row(pos) === this.row(b);
    const sameCol = this.col(pos) === this.col(b);
    if (!sameRow && !sameCol) return 0;
    const step = sameRow ? (pos > b ? 1 : -1) : (pos > b ? this.n : -this.n);
    let moved = 0;
    let cur = b;
    while (cur !== pos) {
      cur += step;
      this.slide(cur);
      moved++;
    }
    return moved;
  }

  /** Randomize into a solvable, non-solved arrangement with the blank bottom-right. */
  scramble(rng = Math.random) {
    const n = this.n;
    const tiles = Array.from({ length: this.size - 1 }, (_, i) => i);
    do {
      for (let i = tiles.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
      }
      this.board = [...tiles, this.blankTile];
      if (!isSolvable(this.board, n)) {
        // Swapping any two non-blank tiles flips the parity and makes it solvable.
        [this.board[0], this.board[1]] = [this.board[1], this.board[0]];
      }
    } while (this.isSolved());
  }
}

/** Standard n-puzzle solvability test (blank is the largest tile id). */
export function isSolvable(board, n) {
  const blankTile = n * n - 1;
  const seq = board.filter((t) => t !== blankTile);
  let inversions = 0;
  for (let i = 0; i < seq.length; i++) {
    for (let j = i + 1; j < seq.length; j++) if (seq[i] > seq[j]) inversions++;
  }
  if (n % 2 === 1) return inversions % 2 === 0;
  const blankRowFromBottom = n - Math.floor(board.indexOf(blankTile) / n);
  return (inversions + blankRowFromBottom) % 2 === 1;
}
