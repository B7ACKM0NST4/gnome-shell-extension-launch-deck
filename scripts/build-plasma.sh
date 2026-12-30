#!/bin/bash
# Baut dist/launch-deck-plasma.tar.gz für KDE Plasma, mit fertigen Übersetzungen.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p dist "$work/launch-deck-plasma/locale"
cp -r plasma/package plasma/install.sh plasma/uninstall.sh plasma/shortcut.sh LICENSE "$work/launch-deck-plasma/"
./plasma/compile-translations.sh "$work/launch-deck-plasma/locale"
tar -C "$work" --owner=0 --group=0 --numeric-owner -czf dist/launch-deck-plasma.tar.gz launch-deck-plasma
ls -lh dist/launch-deck-plasma.tar.gz
