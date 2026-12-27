#!/bin/bash
# Übernimmt geänderte Texte aus dem Code in die Vorlage und alle Übersetzungen.
# Danach die neuen Texte in po/*.po übersetzen und scripts/build.sh ausführen.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")/.."
template=po/launch-deck.pot
# Ohne Fundstellen, sonst ändert jede verschobene Codezeile alle Dateien in po/.
xgettext --from-code=UTF-8 --language=JavaScript -k_ -kn_:1,2 --no-location --package-name=launch-deck -o "$template" \
    src/*.js src/lib/*.js src/lib/animations/*.js
# xgettext lässt den Zeichensatz offen, msgmerge braucht ihn aber.
sed -i 's/charset=CHARSET/charset=UTF-8/' "$template"
for file in po/*.po; do
    [[ -e $file ]] || continue
    msgmerge --quiet --update --backup=none --no-location --no-fuzzy-matching "$file" "$template"
    msgattrib --no-obsolete -o "$file" "$file" # nicht mehr benutzte Texte entfernen
done
