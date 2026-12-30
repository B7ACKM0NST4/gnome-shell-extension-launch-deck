# Launch Deck for KDE Plasma

[Deutsche Fassung](README.de.md) · [Launch Deck for GNOME](../README.md)

A start menu for KDE Plasma on the Windows key: workspaces at the top, apps in groups below. Apps open right on the selected workspace. It runs as a KWin effect and leaves your theme and panel unchanged.

![Launch Deck on Plasma: four workspaces at the top, apps in groups below](../screenshots/launch-deck-plasma.png)

Version 0.1, tested on CachyOS with Plasma 6.8 and Wayland on a single screen. Multiple screens have not been tested yet. X11 is not supported.

## Installation

Download `launch-deck-plasma.tar.gz` from the [release "Plasma 0.1"](https://github.com/B7ACKM0NST4/gnome-shell-extension-launch-deck/releases/tag/plasma-v0.1), then run in the download folder:

```bash
tar xzf launch-deck-plasma.tar.gz
./launch-deck-plasma/install.sh      # without sudo
```

The Windows key now opens Launch Deck. Plasma's application launcher stays available with `Alt+F1` and its button in the panel. After an update, log out and back in once.

From source: `./plasma/install.sh` in the project folder; this also needs the package `gettext`.

## Controls
| | |
|---|---|
| Windows key | open and close |
| Type | search apps, also by keywords |
| Click an app, `Enter` | open it on the selected workspace; if it is already open there, go to its window |
| Middle-click | open and always go to the workspace |
| `Shift`+click, `Shift`+`Enter` | reverse "Go to workspace" and "Stay here" once |
| Click a workspace, `1` to `9` | choose the target |
| Double-click a workspace | go there |
| Plus at the top right, right-click a workspace | add, delete a workspace |
| Mouse wheel, `Page Up/Down`, drag an empty area | rotate the groups |
| Right-click an app | move it to another or a new folder |
| Right-click a group name, `F2` | rename, color, new folder, delete |
| `Esc` | clear the search, close |

The "Dash" folder shows the apps pinned to the task manager. Changing the folder does not change the panel.

## Only available on GNOME

Subfolders, selecting several apps, dragging apps and windows, selectable animations, profiles, the settings window and fixed workspaces.

## Uninstall

```bash
./launch-deck-plasma/uninstall.sh             # keeps your settings
./launch-deck-plasma/uninstall.sh --settings  # also deletes groups and settings
```

The Windows key then opens Plasma's application launcher again.
