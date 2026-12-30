#!/bin/bash
# Baut dist/launch-deck.zip.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")/.."
OUT=$PWD/dist/launch-deck.zip
./scripts/compile.sh src
mkdir -p dist
rm -f "$OUT"
(cd src && zip -qr "$OUT" .)
ls -lh "$OUT"
