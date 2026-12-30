#!/usr/bin/env python3
"""Listet die sichtbaren Programme und die an der Fensterleiste angehefteten als JSON auf.

KWin-Effekte dürfen keine Dateien lesen, darum erledigt das dieses Skript. Es ändert nichts.
"""
import json
import os
import re
import shutil
import subprocess
from pathlib import Path

HOME = Path.home()
CONFIG = Path(os.environ.get("XDG_CONFIG_HOME") or HOME / ".config")
DESKTOPS = [name for name in os.environ.get("XDG_CURRENT_DESKTOP", "KDE").split(":") if name]


def languages():
    """Mögliche Sprachkürzel in .desktop-Dateien, das genaueste zuerst."""
    chosen = os.environ.get("LC_ALL") or os.environ.get("LC_MESSAGES") or os.environ.get("LANG") or ""
    wanted = [entry for entry in os.environ.get("LANGUAGE", "").split(":") if entry] or [chosen]
    found = []
    for entry in wanted:
        base, _, modifier = entry.partition("@")
        base = base.partition(".")[0]
        short = base.partition("_")[0]
        found += [f"{base}@{modifier}", f"{short}@{modifier}"] if modifier else []
        found += [base, short]
    return [entry for entry in dict.fromkeys(found) if entry]


LANGUAGES = languages()
ESCAPES = {"s": " ", "n": " ", "t": " ", "r": " ", "\\": "\\", ";": ";"}


def clean(value):
    return re.sub(r"\\(.)", lambda match: ESCAPES.get(match[1], match[0]), value)


def items(value):
    return [clean(part).strip() for part in re.split(r"(?<!\\);", value) if part.strip()]


def read(path):
    """Abschnitt [Desktop Entry] als Wörterbuch."""
    entry, inside = {}, False
    try:
        lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
    except OSError:
        return entry
    for line in lines:
        line = line.strip()
        if line.startswith("["):
            if inside:
                break
            inside = line == "[Desktop Entry]"
        elif inside and "=" in line and not line.startswith("#"):
            key, _, value = line.partition("=")
            entry.setdefault(key.strip(), value.strip())
    return entry


def local(entry, key):
    return next((entry[f"{key}[{lang}]"] for lang in LANGUAGES if entry.get(f"{key}[{lang}]")), entry.get(key, ""))


def shown(entry):
    if entry.get("Type") != "Application" or not entry.get("Name"):
        return False
    if entry.get("NoDisplay") == "true" or entry.get("Hidden") == "true":
        return False
    only, never = items(entry.get("OnlyShowIn", "")), items(entry.get("NotShowIn", ""))
    if (only and not set(only) & set(DESKTOPS)) or set(never) & set(DESKTOPS):
        return False
    return not entry.get("TryExec") or shutil.which(clean(entry["TryExec"])) is not None


def installed():
    data = os.environ.get("XDG_DATA_DIRS") or "/usr/local/share:/usr/share"
    roots = [os.environ.get("XDG_DATA_HOME") or str(HOME / ".local/share"), *data.split(":")]
    seen, apps = set(), []
    for root in dict.fromkeys(root for root in roots if root):
        folder = Path(root) / "applications"
        for path in sorted(folder.rglob("*.desktop")):
            app = str(path.relative_to(folder)).replace("/", "-")
            if app in seen:
                continue  # eine Datei des Benutzers geht vor
            seen.add(app)
            entry = read(path)
            if shown(entry):
                apps.append({
                    "id": app, "name": clean(local(entry, "Name")), "icon": clean(local(entry, "Icon")) or "application-x-executable",
                    "categories": items(entry.get("Categories", "")), "wmclass": clean(entry.get("StartupWMClass", "")),
                    "words": [word.lower() for word in [*items(local(entry, "Keywords")), clean(local(entry, "GenericName"))] if word],
                    "single": "true" in (entry.get("SingleMainWindow"), entry.get("X-GNOME-SingleWindow")),
                })
    return apps


def preferred(kind):
    """Löst preferred://browser und preferred://filemanager auf."""
    mime = {"browser": "x-scheme-handler/https", "filemanager": "inode/directory", "mailer": "x-scheme-handler/mailto"}.get(kind)
    if not mime or not shutil.which("xdg-mime"):
        return ""
    try:
        return subprocess.run(["xdg-mime", "query", "default", mime], capture_output=True, text=True, timeout=5).stdout.strip()
    except (OSError, subprocess.TimeoutExpired):
        return ""


def pinned():
    """Angeheftete Programme der Fensterleiste; ohne eigene Auswahl die Vorgabe von Plasma."""
    entries = "applications:systemsettings.desktop,preferred://filemanager,preferred://browser"
    try:
        found = re.search(r"^launchers=(.*)$", (CONFIG / "plasma-org.kde.plasma.desktop-appletsrc").read_text(encoding="utf-8", errors="replace"), re.M)
        entries = found[1] if found else entries
    except OSError:
        pass
    ids = []
    for entry in entries.split(","):
        entry = re.sub(r"^\[.*?\]\\?n?", "", entry.strip())
        if entry.startswith("applications:"):
            ids.append(entry.removeprefix("applications:").partition("?")[0])
        elif entry.startswith("preferred://"):
            ids.append(preferred(entry.removeprefix("preferred://")))
        elif entry.startswith("file://"):
            ids.append(entry.partition("?")[0].rpartition("/")[2])
    return [app for app in dict.fromkeys(ids) if app]


print(json.dumps({"apps": installed(), "pinned": pinned()}, ensure_ascii=False))
