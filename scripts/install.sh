#!/bin/bash
# Installiert Launch Deck für den angemeldeten Benutzer. Braucht kein sudo und ändert keine Systemdateien.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")/.."
UUID=launch-deck@b7ackm0nst4
TARGET=${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$UUID
fail() { echo "Aborted: $*" >&2; exit 1; }
[[ $EUID -ne 0 ]] || fail "Please run this without sudo."
for tool in gnome-shell python3 glib-compile-schemas msgfmt gsettings; do
    command -v "$tool" >/dev/null || fail "$tool is missing. On Debian and Ubuntu, install: gettext libglib2.0-bin python3. On CachyOS and Arch: gettext glib2 python"
done
version=$(gnome-shell --version | grep -oE '[0-9]+' | head -1)
grep -q "\"$version\"" src/metadata.json || fail "Launch Deck has not been tested with GNOME Shell $version."

# Erst vollständig vorbereiten, dann tauschen, damit nie eine halbe Fassung geladen wird
mkdir -p "$(dirname "$TARGET")"
NEW=$(mktemp -d "$(dirname "$(dirname "$TARGET")")/launch-deck-neu.XXXXXX")
trap 'rm -rf "$NEW"' EXIT
chmod 755 "$NEW"
cp -r src/. "$NEW/"
./scripts/compile.sh "$NEW"
rm -rf "$TARGET"
mv "$NEW" "$TARGET"
# Bis 0.4 hatte Launch Deck eine andere Kennung. Die alte Fassung entfernen, die Einstellungen bleiben.
for old in "$(dirname "$TARGET")"/launch-deck@*; do
    [[ $old == "$TARGET" ]] || rm -rf "$old"
done
python3 - "$UUID" <<'PY'
import ast, subprocess, sys
def read(key):
    return ast.literal_eval(subprocess.check_output(['gsettings', 'get', 'org.gnome.shell', key], text=True).replace('@as ', ''))
def write(key, value):
    subprocess.check_call(['gsettings', 'set', 'org.gnome.shell', key, str(value)])
uuid = sys.argv[1]
# Einmal ausgeschaltet steht die Extension in dieser Liste, und die hat Vorrang
disabled = read('disabled-extensions')
if uuid in disabled:
    write('disabled-extensions', [entry for entry in disabled if entry != uuid])
enabled = read('enabled-extensions')
wanted = [entry for entry in enabled if entry == uuid or not entry.startswith('launch-deck@')]
if uuid not in wanted:
    wanted.append(uuid)
if wanted != enabled:
    write('enabled-extensions', wanted)
PY
echo "Launch Deck is installed. Now log out and back in (on X11, Alt+F2, r, Enter is enough)."
