# Launch Deck für KDE Plasma

[English version](README.md) · [Launch Deck für GNOME](../README.de.md)

Startmenü für KDE Plasma auf der Windows-Taste: oben die Arbeitsflächen, unten die Programme in Gruppen. Programme öffnen sich direkt auf der gewählten Fläche. Läuft als Effekt in KWin, ohne Eingriff in Theme oder Leiste.

![Launch Deck unter Plasma: oben vier Arbeitsflächen, unten Programme in Gruppen](../screenshots/launch-deck-plasma.png)

Version 0.1, getestet unter CachyOS mit Plasma 6.8 und Wayland auf einem Bildschirm. Mehrere Bildschirme sind noch nicht getestet. X11 wird nicht unterstützt.

## Installieren

`launch-deck-plasma.tar.gz` vom [Release „Plasma 0.1“](https://github.com/B7ACKM0NST4/gnome-shell-extension-launch-deck/releases/tag/plasma-v0.1) herunterladen und im Download-Ordner ausführen:

```bash
tar xzf launch-deck-plasma.tar.gz
./launch-deck-plasma/install.sh      # ohne sudo
```

Danach öffnet die Windows-Taste das Launch Deck. Der Anwendungsstarter von Plasma bleibt über `Alt+F1` und seinen Knopf in der Leiste erreichbar. Nach einem Update einmal ab- und wieder anmelden.

Aus dem Quellcode: `./plasma/install.sh` im Projektordner, dafür wird zusätzlich das Paket `gettext` gebraucht.

## Bedienen
| | |
|---|---|
| Windows-Taste | öffnen und schließen |
| Tippen | Programme suchen, auch nach Suchbegriffen |
| Programm anklicken, `Enter` | auf der gewählten Fläche öffnen; ist es dort schon offen, zu seinem Fenster wechseln |
| Mittlere Maustaste | öffnen und immer zur Fläche wechseln |
| `Umschalt`+Klick, `Umschalt`+`Enter` | „Zur Fläche wechseln“ und „Hier bleiben“ einmalig umkehren |
| Fläche anklicken, `1` bis `9` | Ziel wählen |
| Fläche doppelt anklicken | dorthin wechseln |
| Plus oben rechts, Rechtsklick auf eine Fläche | Fläche anlegen, löschen |
| Mausrad, `Bild auf/ab`, Ziehen auf freier Stelle | Gruppen drehen |
| Rechtsklick auf ein Programm | in einen anderen oder neuen Ordner verschieben |
| Rechtsklick auf einen Gruppennamen, `F2` | umbenennen, Farbe, neuer Ordner, löschen |
| `Esc` | Suche leeren, schließen |

Der Ordner „Dash“ zeigt die Programme, die an der Fensterleiste angeheftet sind. Änderungen am Ordner ändern die Leiste nicht.

## Was es nur unter GNOME gibt

Unterordner, Mehrfachauswahl, Ziehen von Programmen und Fenstern, auswählbare Animationen, Profile, das Einstellungsfenster und feste Arbeitsflächen.

## Entfernen

```bash
./launch-deck-plasma/uninstall.sh             # Einstellungen bleiben erhalten
./launch-deck-plasma/uninstall.sh --settings  # auch Gruppen und Einstellungen löschen
```

Die Windows-Taste öffnet danach wieder den Anwendungsstarter von Plasma.
