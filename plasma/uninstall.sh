#!/bin/bash
# Entfernt das Launch Deck und gibt die Windows-Taste an den Anwendungsstarter von Plasma zurück.
# Mit --settings auch die eigenen Gruppen und Einstellungen.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"
data=${XDG_DATA_HOME:-$HOME/.local/share}
config=${XDG_CONFIG_HOME:-$HOME/.config}
gdbus call --session -d org.kde.KWin -o /Effects -m org.kde.kwin.Effects.unloadEffect launch-deck >/dev/null || true
./shortcut.sh release
kwriteconfig6 --file kwinrc --group Plugins --key launch-deckEnabled --delete
rm -rf "$data/kwin/effects/launch-deck"
rm -f "$data"/locale/*/LC_MESSAGES/launch-deck.mo
if [[ ${1:-} == --settings ]]; then
    rm -f "$config/launch-deckrc"
fi
echo "Launch Deck is removed."
