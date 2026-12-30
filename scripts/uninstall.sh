#!/bin/bash
# Entfernt Launch Deck. Mit --settings (oder --einstellungen) auch Farben, Gruppen und alles andere Eingestellte.
set -euo pipefail
UUID=launch-deck@b7ackm0nst4
TARGET=${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$UUID
[[ $EUID -ne 0 ]] || { echo "Please run this without sudo." >&2; exit 1; }
gnome-extensions disable "$UUID" 2>/dev/null || true
sleep 1
if [[ ${1:-} =~ ^--(settings|einstellungen)$ && -d $TARGET/schemas ]]; then
    GSETTINGS_SCHEMA_DIR=$TARGET/schemas gsettings reset-recursively org.gnome.shell.extensions.launch-deck
fi
rm -rf "$TARGET" "${XDG_CACHE_HOME:-$HOME/.cache}"/{launch-deck,"$UUID"}
echo "Launch Deck has been removed. The Windows key opens the normal overview again."
