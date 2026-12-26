#!/bin/bash
# Entfernt Launch Deck. Mit --einstellungen auch Farben, Gruppen und alles andere Eingestellte.
set -euo pipefail
UUID=launch-deck@andi.local
TARGET=${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$UUID
[[ $EUID -ne 0 ]] || { echo "Bitte ohne sudo starten." >&2; exit 1; }
gnome-extensions disable "$UUID" 2>/dev/null || true
sleep 1
if [[ ${1:-} == --einstellungen && -d $TARGET/schemas ]]; then
    GSETTINGS_SCHEMA_DIR=$TARGET/schemas gsettings reset-recursively org.gnome.shell.extensions.launch-deck
fi
rm -rf "$TARGET" "${XDG_CACHE_HOME:-$HOME/.cache}/launch-deck"
echo "Launch Deck ist entfernt. Die Windows-Taste öffnet wieder die normale Übersicht."
