# Launch Deck

[Deutsche Fassung](README.de.md)

A start menu for GNOME on the Windows key: workspaces at the top, apps in groups below. A line with moving dots shows on which workspace the selected app will open. Your theme, taskbar and apps stay unchanged.

![Launch Deck: five workspaces at the top, apps in groups below, a line connects the selected app with workspace 5](screenshots/launch-deck.png)

**Compatible extensions (both optional):**

- [Grid Workspace Mover](https://github.com/B7ACKM0NST4/gnome-shell-extension-grid-workspace-mover) lets you move workspaces inside Launch Deck too. Version 1.5 or later also moves single windows.
- **Auto Move Windows** assigns fixed workspaces to apps. Launch Deck opens them there and shows it.

**Available in 15 languages:** English, German, French, Spanish, Italian, Dutch, Polish, Portuguese (Brazil), Ukrainian, Russian, Turkish, Czech, Swedish, Japanese and Chinese (simplified).

For GNOME Shell 46 on X11 (Zorin OS 18), GNOME Shell 50 on Wayland (Ubuntu 26.04) and GNOME Shell 51 on Wayland. For KDE Plasma (CachyOS) there is a [separate version](plasma/README.md) with the basic features.

## Requirements

GNOME Shell 46, 50 or 51. Installing from source also needs `python3`, `msgfmt` and `glib-compile-schemas` (Debian/Ubuntu: packages `python3`, `gettext` and `libglib2.0-bin`; CachyOS: `python`, `gettext` and `glib2`).

## Installation

**With the ZIP file:** download `launch-deck.zip` from the [latest release](https://github.com/B7ACKM0NST4/gnome-shell-extension-launch-deck/releases/latest), then run in the download folder:

```bash
gnome-extensions install --force launch-deck.zip
```

Log out and back in, then enable the extension:

```bash
gnome-extensions enable launch-deck@b7ackm0nst4
```

**From source:**

```bash
git clone https://github.com/B7ACKM0NST4/gnome-shell-extension-launch-deck.git
cd gnome-shell-extension-launch-deck
./scripts/install.sh      # without sudo, enables Launch Deck; then log out and back in
```

## Controls

| | |
|---|---|
| Windows key, nine-dot button, `Super+A` | open |
| Type | search apps, including their keywords: "discord" finds Vesktop |
| Click an app, `Enter` | open it on the selected workspace; if it is already open there, go to its window |
| Middle-click an app | open it and go to its workspace right away, whatever the switch at the bottom left says |
| Switch at the bottom left | after launching, go to the workspace or stay and place more apps; `Shift`+`Enter` reverses this once |
| `Ctrl`+click | select individual apps, also across groups |
| `Shift`+click | select all apps from the last clicked one to this one, within a group |
| `Ctrl`+`Shift`+click | add another range to the selection |
| `Enter`, "Open", click a selected app | open the whole selection on the selected workspace; dragging onto a workspace works too |
| Right-click an app | move it, or the whole selection, to another folder; in a folder you created, "Remove from …" puts it back into the folder for its category |
| Right-click an app in the "Dash" folder | "Remove from “Dash”" removes it from the folder only; it also leaves the dashboard if "Sync the “Dash” folder with the dashboard" is on (off by default) |
| Right-click the name "Dash" or an empty area | dim the "Dash" folder, hide it or show it again; how faint it gets is set under "Groups" (25% by default) |
| Eye at the top right | show or hide the search bar; typing still searches |
| Click a workspace, `1` to `9` | choose the target |
| Double-click a workspace | go there |
| Drag an app onto another (middle of the tile) | create a subfolder; dropping it on a subfolder adds it |
| Click a subfolder, `Enter` | unfold and fold it, `Esc` folds it too |
| Middle-click a subfolder | open all apps in it on the selected workspace |
| Drag an app upwards | open it on that workspace, Launch Deck stays open |
| Mouse wheel, `Page Up/Down` | rotate the groups |
| Double-click a group name, `F2` | rename the group; `Enter` saves, `Esc` cancels |
| Drag an app with `Alt` held down | move it within its folder or to another one |
| Drag a group name with `Alt` held down | reorder the groups, above the apps or in the bar at the bottom; `Esc` cancels |
| `Esc` | clear the search, clear the selection, close |

If "Auto Move Windows" assigns a fixed workspace to an app, the app always opens there. If you had chosen another one, the assigned workspace flashes three times.

### Subfolders

Hold an app briefly and drag it onto the middle of another one: both are now in a subfolder, and you can name it right away. A click unfolds it between the apps and the others move aside. In the settings under "General" you can choose a panel instead.

The middle mouse button opens all apps in it on the selected workspace. Apps with a fixed workspace from "Auto Move Windows" open on their own. Launch Deck then goes to the workspace; in the settings you can choose to stay in Launch Deck.

To take an app out, hold `Alt` (or hold the app briefly), drag it out of the subfolder and drop it to the left or right of a tile, above it or below it; it is then in the folder that contains the subfolder. Right-clicking the app works too. Right-click the subfolder to rename it, dissolve it or move it to another folder. With only one app left, it dissolves by itself. Subfolders cannot contain other subfolders.

To place an app next to another one, aim for an edge of the tile (left, right, top or bottom); the middle creates a subfolder.

## Settings

```bash
gnome-extensions prefs launch-deck@b7ackm0nst4
```

- **General:** line, dots, workspace numbers, curvature, transparency at the sides, size, subfolders, search and scrolling
- **Animation:** animations for opening and launching, each with its own controls
- **Colors** and **Groups:** current values and profiles you can save and load
- **Extensions:** lists the compatible extensions
- **Info:** version, developer, links and compatible extensions

## Custom animations

In the settings under "Animation", tab "Custom", click "Create". This creates a commented template in `~/.local/share/launch-deck/animations/`. Every file there gets its own tab. Check files from other people first: they run with your permissions.

## Uninstall

In the project folder:

```bash
./scripts/uninstall.sh             # keeps your settings
./scripts/uninstall.sh --settings  # also deletes colors and groups
```

Without the project folder: `gnome-extensions uninstall launch-deck@b7ackm0nst4`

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
├── plasma/              The separate version for KDE Plasma
├── po/                  Translations (source files)
├── scripts/             Build, install, uninstall and update translations
├── screenshots/         Images for this page
└── LICENSE
```

## Translations

Launch Deck uses the system language and falls back to English. The translations were created with AI and have not been reviewed by native speakers yet.

To add a language, run `msginit -i po/launch-deck.pot -l <code> -o po/<code>.po`, translate the texts, add the code to `po/LINGUAS` and run `./scripts/build.sh`. After changing texts in the code, run `./scripts/update-translations.sh`.

## Changelog

What is new in each version: [CHANGELOG.md](CHANGELOG.md)

## License

[GNU General Public License, version 3](LICENSE) or later (`GPL-3.0-or-later`)
