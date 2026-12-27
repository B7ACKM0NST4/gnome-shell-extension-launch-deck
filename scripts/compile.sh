#!/bin/bash
# Kompiliert Schema und Übersetzungen in den angegebenen Ordner. Wird von build.sh und install.sh benutzt.
set -euo pipefail
target=$(readlink -f "$1")
cd "$(dirname "$(readlink -f "$0")")/.."
glib-compile-schemas --strict "$target/schemas"
rm -rf "$target/locale"
while read -r lang; do
    [[ -n $lang ]] || continue
    mkdir -p "$target/locale/$lang/LC_MESSAGES"
    msgfmt --check-format --check-domain -o "$target/locale/$lang/LC_MESSAGES/launch-deck.mo" "po/$lang.po"
done < po/LINGUAS
