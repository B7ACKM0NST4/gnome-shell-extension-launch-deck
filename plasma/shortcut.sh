#!/bin/bash
# take: Die Windows-Taste öffnet das Launch Deck, der Anwendungsstarter von Plasma behält Alt+F1.
# release: zurück zum Zustand von Plasma.
set -euo pipefail
META=16777250 ALT_F1=150994992
call() { gdbus call --session -d org.kde.kglobalaccel -o /kglobalaccel -m "org.kde.KGlobalAccel.$1" "${@:2}"; }
starter="['plasmashell','activate application launcher','plasmashell','']"
deck="['kwin','Launch Deck','KWin','Launch Deck']"
case ${1:-} in
take)
    call setForeignShortcutKeys "$starter" "[([$ALT_F1,0,0,0],)]" >/dev/null
    call setForeignShortcutKeys "$deck" "[([$META,0,0,0],)]" >/dev/null
    call shortcutKeys "$deck" | grep -q "$META" || { echo "The Windows key is taken. Set it for Launch Deck in System Settings, Shortcuts, KWin." >&2; exit 1; }
    ;;
release)
    call unregister kwin "Launch Deck" >/dev/null
    call setForeignShortcutKeys "$starter" "[([$META,0,0,0],),([$ALT_F1,0,0,0],)]" >/dev/null
    ;;
*)
    echo "Usage: $0 take|release" >&2
    exit 1
    ;;
esac
