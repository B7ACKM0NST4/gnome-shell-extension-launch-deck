#!/bin/bash
# Installiert Launch Deck für den angemeldeten Benutzer. Braucht kein sudo und ändert keine Systemdateien.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")/.."
UUID=launch-deck@andi.local
TARGET=${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$UUID
fail() { echo "Abbruch: $*" >&2; exit 1; }
[[ $EUID -ne 0 ]] || fail "Bitte ohne sudo starten."
for tool in gnome-shell python3 glib-compile-schemas gsettings; do
    command -v "$tool" >/dev/null || fail "$tool fehlt."
done
version=$(gnome-shell --version | grep -oE '[0-9]+' | head -1)
grep -q "\"$version\"" src/metadata.json || fail "Launch Deck ist für GNOME Shell $version nicht getestet."

# Erst vollständig vorbereiten, dann tauschen, damit nie eine halbe Fassung geladen wird
mkdir -p "$(dirname "$TARGET")"
NEW=$(mktemp -d "$(dirname "$(dirname "$TARGET")")/launch-deck-neu.XXXXXX")
trap 'rm -rf "$NEW"' EXIT
chmod 755 "$NEW"
cp -r src/. "$NEW/"
glib-compile-schemas --strict "$NEW/schemas"
rm -rf "$TARGET"
mv "$NEW" "$TARGET"
python3 - "$UUID" <<'PY'
import ast, subprocess, sys
key = ['org.gnome.shell', 'enabled-extensions']
now = ast.literal_eval(subprocess.check_output(['gsettings', 'get', *key], text=True).replace('@as ', ''))
if sys.argv[1] not in now:
    subprocess.check_call(['gsettings', 'set', *key, str(now + [sys.argv[1]])])
PY
echo "Launch Deck ist installiert. Jetzt neu laden: Alt+F2, r, Enter (unter Wayland ab- und wieder anmelden)."
