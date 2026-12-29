#!/bin/bash
# Publish the game to GitHub Pages.
#
# The Box folder stays the source of truth. This script mirrors the site files
# into a git clone on plain local disk (never keep a .git inside Box), commits,
# and pushes; GitHub Pages serves the repository root.
#
#   scripts/deploy.sh            sync, commit, push
#   scripts/deploy.sh --dry-run  show what would change, push nothing
#
# Your own photos in images/ are NOT published; only images/builtin/ is.
set -euo pipefail

SRC="$(cd "$(dirname "$0")/.." && pwd)"
REPO="${SLIDE_PUZZLE_REPO:-jonwillits/slide-puzzle}"
SITE="${SLIDE_PUZZLE_SITE:-$HOME/Documents/Projects/slide_puzzle_site}"
DRY=""
[ "${1:-}" = "--dry-run" ] && DRY="--dry-run"

if [ ! -d "$SITE/.git" ]; then
  echo "Cloning $REPO into $SITE"
  gh repo clone "$REPO" "$SITE"
fi

rsync -a --delete $DRY --itemize-changes \
  --exclude '.git' \
  --exclude '.claude' \
  --exclude '.DS_Store' \
  --exclude 'Slide Puzzle.app' \
  --exclude 'scripts/launcher.applescript' \
  --exclude 'scripts/launcher_icon.png' \
  --include 'images/' \
  --include 'images/builtin/' \
  --include 'images/builtin/**' \
  --exclude 'images/*' \
  "$SRC/" "$SITE/"

[ -n "$DRY" ] && exit 0

touch "$SITE/.nojekyll"
cd "$SITE"
git add -A
if git diff --cached --quiet; then
  echo "Nothing changed; site is up to date."
  exit 0
fi
git commit -q -m "${DEPLOY_MESSAGE:-Deploy from Box $(date '+%Y-%m-%d %H:%M')}"
git push -q
echo "Pushed. The site updates at https://${REPO%%/*}.github.io/${REPO##*/}/ in a minute or two."
