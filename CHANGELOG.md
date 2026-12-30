# Changelog

[Deutsche Fassung](CHANGELOG.de.md)

All notable changes for users of Launch Deck, newest version first.

## Plasma 0.1 – 2026-12-30 (CachyOS)

First version for KDE Plasma, tested on CachyOS with Plasma 6.8 (Wayland). The GNOME extension stays at 0.4.1.

### Added

- **Launch Deck for KDE Plasma:** Windows key, workspaces with live preview, groups, search, opening apps on the selected workspace, moving apps between folders. What is still missing compared to GNOME is listed in the [README for Plasma](plasma/README.md).

## 0.4.1 – 2026-12-30 (Zorin OS and Ubuntu)

### Changed

- **New ID and file name:** the extension is now called `launch-deck@b7ackm0nst4` and the download `launch-deck.zip`. Your settings are kept. When updating from 0.4 or older, the new version turns the old one off. You can then remove the old "Launch Deck" entry in the "Extensions" app.

## 0.4 – 2026-12-30 (Zorin OS and Ubuntu)

Tested on Zorin OS 18 (GNOME 46, X11) and Ubuntu 26.04 (GNOME 50, Wayland).

### Added

- **Subfolders:** drag an app onto the middle of another one to put both into a subfolder. A click unfolds it and the other apps move aside. If you prefer a panel above Launch Deck, change it in the settings under "General".
- **Take apps out:** hold `Alt`, drag them out of the subfolder and drop them to the left or right of a tile, above it or below it. They are then in the folder that contains the subfolder.
- **Open all apps in a subfolder:** middle-click the subfolder. They open on the selected workspace, apps with a fixed workspace from "Auto Move Windows" on their own. Launch Deck then goes to the workspace or stays open; you can choose this under "General".

### Changed

- **Sorting apps with the mouse:** aim for an edge of a tile to place an app there: left, right, top or bottom. The middle now creates a subfolder.

## 0.3 – 2026-12-30 (Zorin OS and Ubuntu)

One release for both systems. Tested on Zorin OS 18 (GNOME 46, X11). Not yet tested on Ubuntu 26.04 (GNOME 50, Wayland); it should work there too, because the new features only use parts of GNOME that Launch Deck 0.2 already used.

### Added

- **Remove apps from the "Dash" folder:** right-click an app there and choose "Remove from “Dash”". It stays in the dashboard. To remove it there too, turn on "Sync the “Dash” folder with the dashboard" in the settings under "Groups" (off by default).
- **Dim or hide "Dash":** right-click the name of the folder or an empty area. Dimmed, the folder is still 25% visible and usable; the value can be changed in the settings under "Groups". While it is hidden, its apps appear in their usual folders.

### Changed

- **"Favorites" is now called "Dash":** the folder with the apps from the dashboard has a new name. If you renamed it yourself, it keeps your name. Other folders can now be called "Favorites".

## 0.2.2 – 2026-12-30 (Zorin OS)

Developed for and tested on Zorin OS 18 (GNOME 46, X11). The new feature has not been tested on Ubuntu yet.

### Added

- **Remove apps from your own folders:** right-click an app in a folder you created and choose "Remove from …". The app is not uninstalled, it goes back to the folder for its category. If that folder does not exist or is hidden, it goes to "Unsorted".

## 0.2.1 – 2026-12-29

### Fixed

- **Apps that are already open:** clicking one now always takes you to its window. With the switch at the bottom left set to stay, nothing happened before.

## 0.2 – 2026-12-29

### Added

- **Middle mouse button:** middle-click an app to open it on the selected workspace and go there right away, whatever the switch at the bottom left says. If the app is already running there, its window comes to the front.
- **Move groups with the mouse:** hold `Alt` and drag the name of a group, above its apps or in the bar at the bottom. The new order is saved, `Esc` cancels. At the left and right edge of the screen, the groups keep rotating.
- **Display while dragging:** in the settings under "Groups", choose whether the other groups move aside immediately (default) or a line marks the new place.
- **GNOME 51:** Launch Deck now also supports GNOME 51. It needs GNOME and does not run on KDE Plasma.

### Fixed

- **Wayland:** apps started on another workspace while Launch Deck stays open now show up in its preview right away.
- **Wayland:** a three-finger swipe no longer opens the overview behind the open Launch Deck.

## 0.1 – 2026-12-27

First release, for GNOME 46 and 50 in 15 languages.
