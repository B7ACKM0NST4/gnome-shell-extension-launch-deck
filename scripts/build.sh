#!/bin/bash
# Baut dist/launch-deck@andi.local.zip.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")/.."
OUT=$PWD/dist/launch-deck@andi.local.zip
glib-compile-schemas --strict src/schemas
mkdir -p dist
rm -f "$OUT"
(cd src && zip -qr "$OUT" .)
ls -lh "$OUT"
