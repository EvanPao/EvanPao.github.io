#!/usr/bin/env bash
# Publie Écho dans un dépôt GitHub Pages : site construit à la racine, code source dans app/.
set -euo pipefail
SRC="$(cd "$(dirname "$0")/.." && pwd)"; REPO="$1"
cd "$SRC" && npm run build >/dev/null
cd "$REPO"
find . -maxdepth 1 -mindepth 1 ! -name .git ! -name Echo.ipa -exec rm -rf {} +
mkdir -p app .github/workflows
cp -r "$SRC/dist/." .
(cd "$SRC" && tar --exclude=./node_modules --exclude=./dist --exclude=./release --exclude=./.git -cf - .) | (cd app && tar -xf -)
cp "$SRC/deploy/refresh.yml" .github/workflows/refresh.yml
cp "$SRC/deploy/ios.yml" .github/workflows/ios.yml
cp "$SRC/deploy/pc.yml" .github/workflows/pc.yml
cp "$SRC/README.md" README.md
cp "$SRC/CLAUDE.md" CLAUDE.md
