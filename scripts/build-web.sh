#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-only
# Playground's browser build of Align (patches/pluraleyes.yaml in github.com/daijro/openplayground), into the folder
# given ($1): the engine (crates/align-core and align-decode, through apps/align-web) as a wasm32-wasip1 module,
# align.wasm, and the page in apps/align-web/www, which needs no build step.
set -euo pipefail
DIST=$(realpath -m "$1")
ROOT=$(cd "$(dirname "$0")/.." && pwd)
TARGET=${CARGO_TARGET_DIR:-$ROOT/apps/align-web/target}
export CARGO_TARGET_DIR="$TARGET"

cd "$ROOT/apps/align-web"
cargo build --release --locked --target wasm32-wasip1

mkdir -p "$DIST"
cp -r www/. "$DIST/"
cp "$TARGET/wasm32-wasip1/release/align_web.wasm" "$DIST/align.wasm"
cp "$ROOT/Support/AppIcon.png" "$DIST/icon.png"
