#!/bin/bash
# Installiert das Launch Deck für KDE Plasma, nur für den angemeldeten Benutzer und ohne sudo.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"
fail() { echo "Aborted: $*" >&2; exit 1; }
[[ $EUID -ne 0 ]] || fail "Please run this without sudo."
for tool in kwin_wayland kstart python3 kwriteconfig6 gdbus; do
    command -v "$tool" >/dev/null || fail "$tool is missing. Launch Deck needs KDE Plasma 6, python and glib2."
done
pgrep -u "$EUID" -x kwin_wayland >/dev/null || fail "Please log in to a Plasma session on Wayland first."
data=${XDG_DATA_HOME:-$HOME/.local/share}
target=$data/kwin/effects/launch-deck

# Übersetzungen: fertig im Paket, sonst aus po/ im Quellcode
if [[ -d locale ]]; then
    locale=$PWD/locale
else
    command -v msgfmt >/dev/null || fail "msgfmt is missing. Install the package gettext."
    locale=$(mktemp -d)
    trap 'rm -rf "$locale"' EXIT
    ./compile-translations.sh "$locale"
fi

update=false
[[ ! -e $target ]] || update=true
mkdir -p "$(dirname "$target")" "$data/locale"
rm -rf "$target"
cp -r package "$target"
cp -r "$locale/." "$data/locale/"

effects() { gdbus call --session -d org.kde.KWin -o /Effects -m "org.kde.kwin.Effects.$1" launch-deck; }
kwriteconfig6 --file kwinrc --group Plugins --key launch-deckEnabled true
effects unloadEffect >/dev/null || true
# KWin merkt sich die Liste der Effekte eine Weile und findet einen neuen kurz nach dem Anmelden noch nicht.
for ((try = 0; try < 60; try++)); do
    effects loadEffect >/dev/null
    [[ $(effects isEffectLoaded) != "(true,)" ]] || break
    ((try != 2)) || echo "Waiting for KWin to find Launch Deck. This can take up to a minute."
    sleep 1
done
[[ $(effects isEffectLoaded) == "(true,)" ]] || fail "KWin does not load Launch Deck. Log out and back in, then run this script again."
./shortcut.sh take

if $update; then
    echo "Launch Deck is updated. Log out and back in to load the new version."
else
    echo "Launch Deck is installed. Press the Windows key to open it."
fi
