# Changelog

[Deutsche Fassung](CHANGELOG.de.md)

All notable changes for users of Launch Deck, newest version first.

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
