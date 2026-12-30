# Launch Deck

[English version](README.md)

Startmenü für GNOME auf der Windows-Taste: oben die Arbeitsflächen, unten die Programme in Gruppen. Eine Leitung mit laufenden Punkten zeigt, auf welcher Fläche das gewählte Programm aufgeht. Theme, Taskleiste und Programme bleiben unverändert.

![Launch Deck: oben fünf Arbeitsflächen, unten Programme in Gruppen, eine Leitung verbindet das gewählte Programm mit Fläche 5](screenshots/launch-deck.png)

**Kompatible Extensions (beide optional):**

- [Grid Workspace Mover](https://github.com/B7ACKM0NST4/gnome-shell-extension-grid-workspace-mover) verschiebt Arbeitsflächen auch im Launch Deck, ab Version 1.5 auch einzelne Fenster.
- **Auto Move Windows** gibt Programmen eine feste Arbeitsfläche. Das Launch Deck öffnet sie dort und zeigt es an.

**In 15 Sprachen:** Englisch, Deutsch, Französisch, Spanisch, Italienisch, Niederländisch, Polnisch, Portugiesisch (Brasilien), Ukrainisch, Russisch, Türkisch, Tschechisch, Schwedisch, Japanisch und Chinesisch (vereinfacht).

Für GNOME Shell 46 unter X11 (Zorin OS 18), GNOME Shell 50 unter Wayland (Ubuntu 26.04) und GNOME Shell 51 unter Wayland. Für KDE Plasma (CachyOS) gibt es eine [eigene Version](plasma/README.de.md) mit den Grundfunktionen.

## Voraussetzungen

GNOME Shell 46, 50 oder 51. Für die Installation aus dem Quellcode außerdem `python3`, `msgfmt` und `glib-compile-schemas` (Debian/Ubuntu: Pakete `python3`, `gettext` und `libglib2.0-bin`; CachyOS: `python`, `gettext` und `glib2`).

## Installieren

**Mit der ZIP-Datei:** `launch-deck.zip` aus dem [neuesten Release](https://github.com/B7ACKM0NST4/gnome-shell-extension-launch-deck/releases/latest) herunterladen und im Download-Ordner ausführen:

```bash
gnome-extensions install --force launch-deck.zip
```

Ab- und wieder anmelden, dann einschalten:

```bash
gnome-extensions enable launch-deck@b7ackm0nst4
```

**Aus dem Quellcode:**

```bash
git clone https://github.com/B7ACKM0NST4/gnome-shell-extension-launch-deck.git
cd gnome-shell-extension-launch-deck
./scripts/install.sh      # ohne sudo, schaltet das Launch Deck ein; danach ab- und wieder anmelden
```

## Bedienen
| | |
|---|---|
| Windows-Taste, Knopf mit neun Punkten, `Super+A` | öffnen |
| Tippen | Programme suchen, auch nach ihren Suchbegriffen: „discord“ findet Vesktop |
| Programm anklicken, `Enter` | auf der gewählten Fläche öffnen; ist es dort schon offen, zu seinem Fenster wechseln |
| Programm mit der mittleren Maustaste anklicken | öffnen und sofort zu seiner Fläche wechseln, egal wie der Schalter unten links steht |
| Schalter unten links | nach dem Klick zur Fläche wechseln oder hier bleiben und weitere Programme verteilen; `Umschalt`+`Enter` kehrt es einmalig um |
| `Strg`+Klick | einzelne Programme auswählen, auch aus verschiedenen Gruppen |
| `Umschalt`+Klick | alle Programme vom zuletzt angeklickten bis hierher auswählen, innerhalb einer Gruppe |
| `Strg`+`Umschalt`+Klick | eine weitere Reihe zur Auswahl hinzufügen |
| `Enter`, „Öffnen“, Klick auf ein ausgewähltes Programm | die ganze Auswahl auf der gewählten Fläche öffnen; Ziehen auf eine Fläche geht auch |
| Programm rechts anklicken | in einen anderen Ordner verschieben, auch eine ganze Auswahl; in selbst angelegten Ordnern legt „Aus … entfernen“ es zurück in den Ordner seiner Kategorie; abschaltbar mit „Ordnermenü“ unten rechts |
| Auge oben rechts | Suchleiste ein- und ausblenden, Tippen sucht trotzdem |
| Schalter „Einstellungen“ rechts unten | Einstellungen in der Fußzeile und Zahnräder an den Ordnern ein- und ausblenden |
| Fläche anklicken, `1` bis `9` | Ziel wählen |
| Fläche doppelklicken | dorthin wechseln |
| Programm auf ein anderes ziehen (Mitte der Kachel) | Unterordner anlegen; auf einen Unterordner ziehen legt es hinein |
| Unterordner anklicken, `Enter` | auf- und zuklappen, auch mit `Esc` |
| Unterordner mit der mittleren Maustaste anklicken | alle Programme darin auf der gewählten Fläche öffnen |
| Programm nach oben ziehen | auf der Fläche öffnen, das Launch Deck bleibt offen |
| Mausrad, `Bild auf/ab` | Gruppen drehen |
| Gruppennamen mit gedrückter `Alt`-Taste ziehen | Reihenfolge der Gruppen ändern, über den Programmen oder in der Leiste unten; `Esc` bricht ab |
| Gruppennamen doppelt oder rechts anklicken, `F2` | Gruppe umbenennen; `Enter` speichert, `Esc` bricht ab |
| `Esc` | Suche leeren, Auswahl aufheben, schließen |

Hat ein Programm in der Extension „Auto Move Windows“ eine feste Arbeitsfläche, öffnet es immer dort. War eine andere gewählt, blinkt die Vorgabe-Fläche dreimal und eine Zeile darunter nennt das Programm.

Mit der Extension „Grid Workspace Mover“ lassen sich die Arbeitsflächen auch hier mit der Maus verschieben. Einzelne Fenster zieht man ab Version 1.5 mit der Taste, die dort unter „Einzelne Programme verschieben“ eingestellt ist (Standard: `Alt`).

## Einstellen
`gnome-extensions prefs launch-deck@b7ackm0nst4` oder in der App „Erweiterungen“:
- **Allgemein:** Leitung an oder aus, Verlauf hinter den Programmen, über ihnen oder in den Lücken, Tempo und Anzahl der Punkte, Suchleiste und Leitung versetzt oder auf einer Höhe, Krümmung bis 180 Grad, Transparenz an den Seiten, Größe, Gruppen endlos drehen, Scrollrichtung umkehren, wie Unterordner aufgehen und was nach dem Mittelklick darauf geschieht
- **Animation:** jede Animation in einem eigenen Tab mit ihren Reglern; unter „Allgemein“ die Auswahl für das Öffnen und das Starten, das allgemeine Tempo und ob das Wechseln auf die Animation wartet
- **Nummern der Arbeitsflächen:** immer 1 bis x der Reihe nach, oder jede Fläche behält beim Verschieben ihre Nummer; mit Knopf zum Zurücksetzen
- **Farben:** Tab für die aktuellen Farben (wirken sofort) und Tab für Farbprofile
- **Gruppen:** Tab für die aktuellen Gruppen (anzeigen, umbenennen, anlegen, sortieren, Hintergrundfarbe, Programme verschieben, sortieren oder entfernen; ob Gruppen beim Ziehen sofort rücken oder ein Strich den Platz zeigt) und Tab für Gruppenprofile. Entfernte und neu installierte Programme liegen in „Unsortiert“.
- **Profile:** Vorlagen bleiben unverändert. „Speichern unter …“ legt ein eigenes Profil an, das sich jede weitere Änderung sofort merkt.
- **Erweiterungen:** zeigt die kompatiblen Extensions
- **Info:** Version, Entwickler, Links zu GitHub und Discord, kompatible Extensions

### Ordner und Dash

Der Ordner „Dash“ zeigt die Programme aus dem Dashboard. Rechtsklick auf ein Programm, dann „Aus ‚Dash‘ entfernen“ nimmt es nur aus dem Ordner, im Dashboard bleibt es. Soll es auch dort verschwinden, in den Einstellungen unter „Gruppen“ den Schalter „Ordner ‚Dash‘ mit dem Dashboard abgleichen“ einschalten (Standard: aus). „Zum Dashboard hinzufügen“ und „Aus dem Dashboard entfernen“ ändern immer das Dashboard.

Rechtsklick auf den Namen „Dash“ oder eine freie Stelle schwächt den Ordner ab, blendet ihn aus oder zeigt ihn wieder. Abgeschwächt ist er noch zu 25 % sichtbar; der Wert steht in den Einstellungen unter „Gruppen“. Ausgeblendet stehen seine Programme in ihren gewöhnlichen Ordnern.

Ordner im Launch Deck: Das Zahnrad links am Namen eines Ordners oder ein Rechtsklick darauf öffnet Umbenennen, neuer Ordner, Löschen und Hintergrundfarbe, auch zum Mischen eigener Farben. Die Leiste unten übernimmt die Farbe. Programme aus einem gelöschten Ordner landen in „Unsortiert“. Doppelklick benennt direkt um. Programme lassen sich auf den Namen eines Ordners ziehen.

### Unterordner

Ein Programm kurz gedrückt halten und auf die Mitte eines anderen ziehen: Beide liegen dann in einem Unterordner, der gleich einen Namen bekommt. Ein Klick klappt ihn zwischen den Programmen auf, die anderen rücken zur Seite. In den Einstellungen unter „Allgemein“ lässt sich stattdessen ein Feld über dem Launch Deck wählen.

Die mittlere Maustaste öffnet alle Programme darin auf der gewählten Fläche. Programme mit fester Arbeitsfläche aus „Auto Move Windows“ gehen auf ihrer eigenen auf. Danach wechselt das Launch Deck zur Fläche; in den Einstellungen lässt es sich auf „Im Launch Deck bleiben“ umstellen.

Herausnehmen: das Programm mit gedrückter `Alt`-Taste (oder nach kurzem Halten) aus dem Unterordner ziehen und links, rechts, über oder unter einer Kachel loslassen; es liegt dann im Ordner darüber. Rechtsklick auf das Programm geht auch. Rechtsklick auf den Unterordner benennt ihn um, löst ihn auf oder verschiebt ihn in einen anderen Ordner. Mit nur noch einem Programm löst er sich von selbst auf. Unterordner in Unterordnern gibt es nicht.

### Programme sortieren

Mit gedrückter Alt-Taste ziehen verschiebt ein Programm sofort, im eigenen Ordner oder in einen anderen. Ist der Ordner gerade nicht zu sehen, geht auch sein Name in der Leiste unten. Ohne Alt die Kachel kurz gedrückt halten (oder senkrecht ziehen) und zwischen zwei andere legen, auch in einer anderen Gruppe. Zum Einsortieren auf den Rand einer Kachel zielen (links, rechts, oben oder unten), in der Mitte entsteht ein Unterordner.

## Eigene Animationen
In den Einstellungen unter „Animation“, Tab „Eigene“, auf „Anlegen“ klicken. Das legt eine erklärte Vorlage in `~/.local/share/launch-deck/animations/` an. Jede Datei dort bekommt einen eigenen Tab mit ihren Reglern. Weitergeben heißt: die Datei verschicken und dort ablegen. Fremde Dateien vorher ansehen, sie laufen mit deinen Rechten. Beim Entfernen von Launch Deck bleibt der Ordner erhalten.

## Entfernen

Im Projektordner:

```bash
./scripts/uninstall.sh             # Einstellungen bleiben erhalten
./scripts/uninstall.sh --settings  # auch Farben und Gruppen löschen
```

Ohne Projektordner: `gnome-extensions uninstall launch-deck@b7ackm0nst4`

## Übersetzungen

Das Launch Deck richtet sich nach der Systemsprache, sonst ist es Englisch. Die Übersetzungen sind mit KI entstanden und noch nicht von Muttersprachlern geprüft.

Neue Sprache: `msginit -i po/launch-deck.pot -l <Kürzel> -o po/<Kürzel>.po` ausführen, Texte übersetzen, das Kürzel in `po/LINGUAS` eintragen und `./scripts/build.sh` ausführen. Nach Textänderungen im Code `./scripts/update-translations.sh` ausführen.

## Änderungen

Was in jeder Version neu ist: [CHANGELOG.de.md](CHANGELOG.de.md)

## Lizenz
[GNU General Public License, Version 3](LICENSE) oder neuer (`GPL-3.0-or-later`)
