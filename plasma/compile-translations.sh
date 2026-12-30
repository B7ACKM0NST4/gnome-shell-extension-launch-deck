#!/bin/bash
# Kompiliert die gemeinsamen Übersetzungen aus po/ in den angegebenen Ordner.
set -euo pipefail
target=$(readlink -f "$1")
cd "$(dirname "$(readlink -f "$0")")/.."
while read -r lang; do
    [[ -n $lang ]] || continue
    mkdir -p "$target/$lang/LC_MESSAGES"
    msgfmt --check-format --check-domain -o "$target/$lang/LC_MESSAGES/launch-deck.mo" "po/$lang.po"
done < po/LINGUAS
