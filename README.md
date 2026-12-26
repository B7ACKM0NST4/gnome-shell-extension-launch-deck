# Launch Deck

[Deutsche Fassung](README.de.md)

A start menu for GNOME on the Windows key: workspaces at the top, apps in groups below. A line with moving dots shows on which workspace the selected app will open. Your theme, taskbar and apps stay unchanged.

**Compatible with Grid Workspace Mover:** this separate extension lets you move workspaces inside Launch Deck too. It is not required.

**Language:** the interface is currently available in German only.

Tested with GNOME Shell 46 (Ubuntu 24.04, base of Zorin OS 18) and GNOME Shell 50 (Ubuntu 26.04).

## Installation

```bash
./scripts/install.sh      # without sudo, then log out and back in
```

## Controls

| | |
|---|---|
| Windows key, nine-dot button, `Super+A` | open |
| Type | search apps, including their keywords: "discord" finds Vesktop |
| Click an app, `Enter` | open it on the selected workspace |
| Switch at the bottom left | after launching, go to the workspace or stay and place more apps; `Shift`+`Enter` reverses this once |
| `Ctrl`+click | select individual apps, also across groups |
| `Shift`+click | select all apps from the last clicked one to this one, within a group |
| `Ctrl`+`Shift`+click | add another range to the selection |
| `Enter`, "Öffnen", click a selected app | open the whole selection on the selected workspace; dragging onto a workspace works too |
| Right-click an app | move it, or the whole selection, to another folder |
| Eye at the top right | show or hide the search bar; typing still searches |
| Click a workspace, `1` to `9` | choose the target |
| Double-click a workspace | go there |
| Drag an app upwards | open it on that workspace, Launch Deck stays open |
| Mouse wheel, `Page Up/Down` | rotate the groups |
| Double-click a group name, `F2` | rename the group; `Enter` saves, `Esc` cancels |
| Drag an app with `Alt` held down | move it within its folder or to another one |
| `Esc` | clear the search, clear the selection, close |

If "Auto Move Windows" assigns a fixed workspace to an app, the app always opens there. If you had chosen another one, the assigned workspace flashes three times.

## Settings

```bash
gnome-extensions prefs launch-deck@andi.local
```

- **Allgemein (General):** line, dots, workspace numbers, curvature, transparency at the sides, size, search and scrolling
- **Animation:** animations for opening and launching, each with its own controls
- **Farben (Colors)** and **Gruppen (Groups):** current values and profiles you can save and load
- **Erweiterungen (Extensions):** turn compatible extensions on and off
- **Info:** version, developer, links and compatible extensions

## Custom animations

In the settings under "Animation", tab "Eigene", click "Anlegen". This creates a commented template in `~/.local/share/launch-deck/animations/`. Every file there gets its own tab. Check files from other people first: they run with your permissions.

## Uninstall

```bash
./scripts/uninstall.sh                  # keeps your settings
./scripts/uninstall.sh --einstellungen  # also deletes colors and groups
```

## Project structure

```text
├── src/                 The extension itself
│   ├── metadata.json        Name, ID and supported GNOME versions
│   ├── extension.js         Entry point: enables and disables everything
│   ├── prefs.js             Entry point: settings window
│   ├── assets/              Developer logo
│   ├── lib/                 Start menu, groups, profiles, settings pages
│   │   └── animations/          Built-in animations and the template
│   └── schemas/             Setting keys, ranges and defaults
├── scripts/             Build, install and uninstall
└── LICENSE
```

## License

[GNU General Public License, version 3](LICENSE) or later (`GPL-3.0-or-later`)
