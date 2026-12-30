# Änderungen

[English version](CHANGELOG.md)

Alle wichtigen Änderungen für Nutzer des Launch Decks, die neueste Version zuerst.

## Plasma 0.1 – 30.12.2026 (CachyOS)

Erste Version für KDE Plasma, getestet unter CachyOS mit Plasma 6.8 (Wayland). Die GNOME-Extension bleibt bei 0.4.1.

### Neu

- **Launch Deck für KDE Plasma:** Windows-Taste, Arbeitsflächen mit Live-Vorschau, Gruppen, Suche, Programme auf der gewählten Fläche öffnen, Programme zwischen Ordnern verschieben. Was gegenüber GNOME noch fehlt, steht im [README für Plasma](plasma/README.de.md).

## 0.4.1 – 30.12.2026 (Zorin OS und Ubuntu)

### Geändert

- **Neue Kennung und neuer Dateiname:** Die Extension heißt jetzt `launch-deck@b7ackm0nst4`, der Download `launch-deck.zip`. Deine Einstellungen bleiben erhalten. Beim Update von 0.4 oder älter schaltet die neue Version die alte ab. Den alten Eintrag „Launch Deck“ kannst du danach in der App „Erweiterungen“ entfernen.

## 0.4 – 30.12.2026 (Zorin OS und Ubuntu)

Getestet unter Zorin OS 18 (GNOME 46, X11) und Ubuntu 26.04 (GNOME 50, Wayland).

### Neu

- **Unterordner:** ein Programm auf die Mitte eines anderen ziehen legt beide in einen Unterordner. Ein Klick klappt ihn auf, die anderen Programme rücken zur Seite. Wer lieber ein Feld über dem Launch Deck hat, stellt es in den Einstellungen unter „Allgemein“ um.
- **Programme herausnehmen:** mit gedrückter `Alt`-Taste aus dem Unterordner ziehen und links, rechts, über oder unter einer Kachel loslassen. Sie liegen dann im Ordner darüber.
- **Alle Programme eines Unterordners öffnen:** mittlere Maustaste auf den Unterordner. Sie gehen auf der gewählten Fläche auf, Programme mit fester Arbeitsfläche aus „Auto Move Windows“ auf ihrer eigenen. Danach wechselt das Launch Deck zur Fläche oder bleibt offen, einstellbar unter „Allgemein“.

### Geändert

- **Programme mit der Maus sortieren:** zum Einsortieren auf den Rand einer Kachel zielen: links, rechts, oben oder unten. Die Mitte legt jetzt einen Unterordner an.

## 0.3 – 30.12.2026 (Zorin OS und Ubuntu)

Ein gemeinsames Release für beide Systeme. Getestet unter Zorin OS 18 (GNOME 46, X11). Unter Ubuntu 26.04 (GNOME 50, Wayland) noch nicht getestet; es sollte auch dort laufen, weil die neuen Funktionen nur Teile von GNOME benutzen, die schon Launch Deck 0.2 benutzt hat.

### Neu

- **Programme aus dem Ordner „Dash“ entfernen:** Rechtsklick auf ein Programm darin, dann „Aus ‚Dash‘ entfernen“. Im Dashboard bleibt es. Soll es auch dort verschwinden, in den Einstellungen unter „Gruppen“ den Schalter „Ordner ‚Dash‘ mit dem Dashboard abgleichen“ einschalten (Standard: aus).
- **„Dash“ abschwächen oder ausblenden:** Rechtsklick auf den Namen des Ordners oder eine freie Stelle. Abgeschwächt ist der Ordner noch zu 25 % sichtbar und weiter benutzbar; der Wert lässt sich in den Einstellungen unter „Gruppen“ ändern. Ausgeblendet stehen seine Programme in ihren gewöhnlichen Ordnern.

### Geändert

- **„Favoriten“ heißt jetzt „Dash“:** Der Ordner mit den Programmen aus dem Dashboard hat einen neuen Namen. Wer ihn selbst umbenannt hat, behält seinen Namen. Andere Ordner können jetzt „Favoriten“ heißen.

## 0.2.2 – 30.12.2026 (Zorin OS)

Für Zorin OS 18 (GNOME 46, X11) entwickelt und dort getestet. Unter Ubuntu ist die neue Funktion noch nicht getestet.

### Neu

- **Programme aus eigenen Ordnern entfernen:** Rechtsklick auf ein Programm in einem selbst angelegten Ordner, dann „Aus … entfernen“. Das Programm wird nicht deinstalliert, es kommt zurück in den Ordner seiner Kategorie. Gibt es den nicht oder ist er ausgeblendet, kommt es in „Unsortiert“.

## 0.2.1 – 29.12.2026

### Behoben

- **Bereits geöffnete Programme:** Ein Klick darauf führt jetzt immer zu ihrem Fenster. Stand der Schalter unten links auf Bleiben, passierte bisher nichts.

## 0.2 – 29.12.2026

### Neu

- **Mittlere Maustaste:** Ein Klick mit der mittleren Maustaste öffnet ein Programm auf der gewählten Arbeitsfläche und wechselt sofort dorthin, egal wie der Schalter unten links steht. Läuft es dort schon, kommt sein Fenster nach vorn.
- **Gruppen mit der Maus verschieben:** `Alt` gedrückt halten und am Namen einer Gruppe ziehen, über ihren Programmen oder in der Leiste unten. Die neue Reihenfolge wird gespeichert, `Esc` bricht ab. Am linken und rechten Bildschirmrand drehen sich die Gruppen weiter.
- **Anzeige beim Ziehen:** in den Einstellungen unter „Gruppen“ wählen, ob die anderen Gruppen sofort rücken (Standard) oder ein Strich den neuen Platz zeigt.
- **GNOME 51:** Das Launch Deck unterstützt jetzt auch GNOME 51. Es braucht GNOME und läuft nicht unter KDE Plasma.

### Behoben

- **Wayland:** Programme, die bei offenem Launch Deck auf einer anderen Arbeitsfläche starten, sind dort sofort in der Vorschau zu sehen.
- **Wayland:** Wischen mit drei Fingern öffnet nicht mehr die Übersicht hinter dem offenen Launch Deck.

## 0.1 – 27.12.2026

Erste Version, für GNOME 46 und 50 in 15 Sprachen.
