# Launch Deck

[English version](README.md)

Startmenü für GNOME auf der Windows-Taste: oben die Arbeitsflächen, unten die Programme in Gruppen. Eine Leitung mit laufenden Punkten zeigt, auf welcher Fläche das gewählte Programm aufgeht. Theme, Taskleiste und Programme bleiben unverändert.

**Kompatibel mit Grid Workspace Mover:** Mit dieser eigenständigen Extension lassen sich die Arbeitsflächen auch im Launch Deck verschieben. Sie ist nicht nötig.

**Sprache:** Die Oberfläche gibt es derzeit nur auf Deutsch.

Getestet mit GNOME Shell 46 (Ubuntu 24.04, Basis von Zorin OS 18) und GNOME Shell 50 (Ubuntu 26.04).

## Installieren
```
./scripts/install.sh      # ohne sudo, danach einmal ab- und wieder anmelden
```

## Bedienen
| | |
|---|---|
| Windows-Taste, Knopf mit neun Punkten, `Super+A` | öffnen |
| Tippen | Programme suchen, auch nach ihren Suchbegriffen: „discord“ findet Vesktop |
| Programm anklicken, `Enter` | auf der gewählten Fläche öffnen |
| Schalter unten links | nach dem Klick zur Fläche wechseln oder hier bleiben und weitere Programme verteilen; `Umschalt`+`Enter` kehrt es einmalig um |
| `Strg`+Klick | einzelne Programme auswählen, auch aus verschiedenen Gruppen |
| `Umschalt`+Klick | alle Programme vom zuletzt angeklickten bis hierher auswählen, innerhalb einer Gruppe |
| `Strg`+`Umschalt`+Klick | eine weitere Reihe zur Auswahl hinzufügen |
| `Enter`, „Öffnen“, Klick auf ein ausgewähltes Programm | die ganze Auswahl auf der gewählten Fläche öffnen; Ziehen auf eine Fläche geht auch |
| Programm rechts anklicken | in einen anderen Ordner verschieben, auch eine ganze Auswahl; abschaltbar mit „Ordnermenü“ unten rechts |
| Auge oben rechts | Suchleiste ein- und ausblenden, Tippen sucht trotzdem |
| Schalter „Einstellungen“ rechts unten | Einstellungen in der Fußzeile und Zahnräder an den Ordnern ein- und ausblenden |
| Fläche anklicken, `1` bis `9` | Ziel wählen |
| Fläche doppelklicken | dorthin wechseln |
| Programm nach oben ziehen | auf der Fläche öffnen, das Launch Deck bleibt offen |
| Mausrad, `Bild auf/ab` | Gruppen drehen |
| Gruppennamen doppelt oder rechts anklicken, `F2` | Gruppe umbenennen; `Enter` speichert, `Esc` bricht ab |
| `Esc` | Suche leeren, Auswahl aufheben, schließen |

Hat ein Programm in der Extension „Auto Move Windows“ eine feste Arbeitsfläche, öffnet es immer dort. War eine andere gewählt, blinkt die Vorgabe-Fläche dreimal und eine Zeile darunter nennt das Programm.

Mit der Extension „Grid Workspace Mover“ (ab 1.3) lassen sich die Arbeitsflächen auch hier mit der Maus verschieben. Fenster zieht man dann mit gedrückter `Strg`-Taste.

## Einstellen
`gnome-extensions prefs launch-deck@andi.local` oder in der App „Erweiterungen“:
- **Allgemein:** Leitung an oder aus, Verlauf hinter den Programmen, über ihnen oder in den Lücken, Tempo und Anzahl der Punkte, Suchleiste und Leitung versetzt oder auf einer Höhe, Krümmung bis 180 Grad, Transparenz an den Seiten, Größe, Gruppen endlos drehen, Scrollrichtung umkehren
- **Animation:** jede Animation in einem eigenen Tab mit ihren Reglern; unter „Allgemein“ die Auswahl für das Öffnen und das Starten, das allgemeine Tempo und ob das Wechseln auf die Animation wartet
- **Nummern der Arbeitsflächen:** immer 1 bis x der Reihe nach, oder jede Fläche behält beim Verschieben ihre Nummer; mit Knopf zum Zurücksetzen
- **Farben:** Tab für die aktuellen Farben (wirken sofort) und Tab für Farbprofile
- **Gruppen:** Tab für die aktuellen Gruppen (anzeigen, umbenennen, anlegen, sortieren, Hintergrundfarbe, Programme verschieben, sortieren oder entfernen) und Tab für Gruppenprofile. Entfernte und neu installierte Programme liegen in „Unsortiert“.
- **Profile:** Vorlagen bleiben unverändert. „Speichern unter …“ legt ein eigenes Profil an, das sich jede weitere Änderung sofort merkt.
- **Erweiterungen:** kompatible Extensions ein- und ausschalten, derzeit Grid Workspace Mover
- **Info:** Version, Entwickler, Links zu GitHub und Discord, kompatible Extensions

### Ordner und Favoriten

Der Ordner „Favoriten“ zeigt die Programme aus dem Dashboard. Rechtsklick auf ein Programm fügt es zum Dashboard hinzu oder entfernt es dort. Andere Änderungen am Ordner bleiben im Launch Deck, außer „Favoriten mit dem Dashboard abgleichen“ ist an.

Ordner im Launch Deck: Das Zahnrad links am Namen eines Ordners oder ein Rechtsklick darauf öffnet Umbenennen, neuer Ordner, Löschen und Hintergrundfarbe, auch zum Mischen eigener Farben. Die Leiste unten übernimmt die Farbe. Programme aus einem gelöschten Ordner landen in „Unsortiert“. Doppelklick benennt direkt um. Programme lassen sich auf den Namen eines Ordners ziehen.

### Programme sortieren

Mit gedrückter Alt-Taste ziehen verschiebt ein Programm sofort, im eigenen Ordner oder in einen anderen. Ist der Ordner gerade nicht zu sehen, geht auch sein Name in der Leiste unten. Ohne Alt die Kachel kurz gedrückt halten (oder senkrecht ziehen) und zwischen zwei andere legen, auch in einer anderen Gruppe.

## Eigene Animationen
In den Einstellungen unter „Animation“, Tab „Eigene“, auf „Anlegen“ klicken. Das legt eine erklärte Vorlage in `~/.local/share/launch-deck/animations/` an. Jede Datei dort bekommt einen eigenen Tab mit ihren Reglern. Weitergeben heißt: die Datei verschicken und dort ablegen. Fremde Dateien vorher ansehen, sie laufen mit deinen Rechten. Beim Entfernen von Launch Deck bleibt der Ordner erhalten.

## Entfernen
```
./scripts/uninstall.sh                  # Einstellungen bleiben erhalten
./scripts/uninstall.sh --einstellungen  # auch Farben und Gruppen löschen
```

## Lizenz
[GNU General Public License, Version 3](LICENSE) oder neuer (`GPL-3.0-or-later`)
