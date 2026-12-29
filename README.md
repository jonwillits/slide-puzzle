# Slide Puzzle

A sliding picture puzzle in the browser: a photo is cut into a 3×3, 4×4, or 5×5 grid with one tile missing, scrambled, and you slide tiles into the gap until the picture is restored. Styled to match the BCOG 100 course app.

## Run it

**Easiest: double-click `Slide Puzzle.app`** in this folder. It starts the little local web server if it isn't already running and opens the game in Google Chrome. Drag the app to the Dock or copy it to the Desktop for a one-click launch. If macOS says it can't check the app for malicious software, right-click it and choose Open once; after that a normal double-click works. The app is built from `scripts/launcher.applescript` (see the comment there to rebuild it).

By hand, the app is plain HTML, CSS, and JavaScript with no dependencies and no build step. It has to be served over http (not opened as a file) so the pictures load. From this folder:

```bash
python3 -m http.server 5180 --bind 127.0.0.1
```

Then open <http://localhost:5180/>. In the Claude desktop app the `.claude/launch.json` here starts the same server under the name `slide-puzzle`.

## On an iPad (or any device): the hosted version

The game is also published as an installable web app at **<https://jonwillits.github.io/slide-puzzle/>**. On the iPad, open that link in Safari, tap the Share button, then **Add to Home Screen**. It then opens full-screen with its own icon and works offline after the first visit. On iPadOS there is no folder picker, so the button reads **Choose photos…** and opens the Photos library instead (you can select several at once). Your own photos never leave the device.

To publish a new version after editing the game here:

```bash
scripts/deploy.sh
```

That mirrors this folder into a git clone at `~/Documents/Projects/slide_puzzle_site` (code never lives in Box, see the bcogapp README), commits, and pushes; GitHub Pages serves the repository root at the address above within a minute or two. Your own pictures in `images/` are deliberately **not** published; only `images/builtin/` is. Use `scripts/deploy.sh --dry-run` to see what would change.

## Playing

- **Picture**: the dropdown lists, in order, any folder you chose, **your own pictures in this game's `images/` folder**, and the built-in pictures. Your `images/` folder is the default: drop photos in there and they appear the next time the page loads, no editing needed, and the first one is selected automatically. **Choose folder…** opens any other folder on your computer for this visit. Every image (jpg, png, gif, webp, bmp, avif, svg) is center-cropped to a square. The browser only reads the files you pick, nothing is uploaded anywhere.
- **Grid size**: 3×3, 4×4, or 5×5. Changing it starts a new game.
- **Moving tiles**: click any tile in the same row or column as the gap to slide it (and everything between) toward the gap. Arrow keys slide the tile next to the gap in that direction.
- **Hint** (or press `H`): a yellow box marks the tile to slide next. A hint counts once per position; asking again before you move doesn't add to the count.
- **Show reference picture** and **Show tile numbers** are optional aids. Tile numbers give the solved order left to right, top to bottom.
- **New game** (or `N`) re-scrambles the current picture.
- Moves, elapsed time (starting at your first move), and hints used are shown on the left. Your best solve per picture and size is remembered in the browser's local storage.
- When the last tile lands, the missing piece fills in, confetti falls, and you get your stats.

## How the hint works

For 3×3 the hint is the first move of an optimal solution, found by A* search over the whole board. For 4×4 and 5×5 an optimal search is too slow in a browser, so the hint follows the way people solve these puzzles: finish the top row, then the next, until two rows remain; then finish those two rows column by column from the left; then rotate the final 2×2 block into place. Each stage is a small A* search that only moves that stage's tiles and never disturbs tiles already placed. Following the hints always finishes the puzzle, but not in the fewest possible moves.

## Files

```
index.html                 page structure
css/style.css              theme (palette mirrored from bcogapp) and layout
js/main.js                 UI, game state, timer, stats, completion
js/puzzle.js               board model: moves, line slides, solvable scramble
js/solver.js               hint solver (optimal A* for 3×3, staged A* for larger)
js/confetti.js             the celebration
images/                    your own pictures (auto-listed; the default source)
images/builtin/            the generated built-in pictures + manifest.json
icons/                     app icons (PWA, Apple touch icon, favicon)
manifest.webmanifest       web app manifest (name, icons, standalone display)
sw.js                      service worker: offline play, network-first updates
scripts/make_default_images.py   regenerates the built-in pictures and their manifest
scripts/make_icons.py      regenerates icons/
scripts/deploy.sh          publishes to GitHub Pages (see above)
scripts/launcher.applescript     source of Slide Puzzle.app
Slide Puzzle.app           double-click launcher (starts the server, opens Chrome)
.claude/launch.json        dev-server definition for the Claude desktop app
```

The auto-listing of `images/` relies on the server answering a folder request with a page of links, which Python's `http.server` does. If you serve the folder some other way and the list comes up empty, add an `images/manifest.json` listing the filenames and the app will use that instead.
