// Vorlage für eine eigene Animation. Diese Datei ändern und speichern, danach in den Einstellungen auswählen.
// Beim nächsten Öffnen der Einstellungen und des Launch Decks gilt die geänderte Fassung.
// Weitergeben: einfach diese Datei verschicken. Dateien von anderen vorher ansehen, sie laufen mit deinen Rechten.
export default {
    // Überschrift und Text in den Einstellungen
    name: 'Meine Animation',
    description: 'Die Programme fallen von oben herein.',

    // 'oeffnen': Die Programme erscheinen. 'starten': Das Symbol eines Programms bewegt sich zur Arbeitsfläche.
    when: 'oeffnen',

    // Jeder Eintrag wird ein Regler. 'dauer' muss es geben, sie zählt in Millisekunden.
    options: [
        {key: 'dauer', name: 'Dauer', note: 'In Millisekunden', min: 200, max: 3000, step: 50, value: 900},
        {key: 'hoehe', name: 'Fallhöhe', note: 'In Pixeln', min: 50, max: 1000, step: 50, value: 400},
    ],

    // Optional: läuft einmal je Programm, etwa für Zufallswerte. Das Ergebnis kommt bei frame als "own" an.
    prepare(tile, scene) {
        return {delay: Math.random() * 0.4};
    },

    // Wird für jedes Bild aufgerufen. share läuft von 0 (Anfang) bis 1 (Ende).
    // Bei 'oeffnen':
    //   tile:  x, y (Abstand zur Bildmitte), row, away (Spalten bis zur Mitte), index, count
    //   zurück: x, y (Versatz in Pixeln), scale, scaleX, scaleY, turn (Grad), opacity (0 bis 1); was fehlt, bleibt normal
    // Bei 'starten' heißt der erste Wert path:
    //   path:  from {x, y}, to {x, y}, line (Höhe der Leitung), hand (true: mit der Maus losgelassen)
    //   zurück: x, y (Stelle auf dem Bildschirm), scale, turn, opacity
    // scene: width, height, options (die eingestellten Werte)
    frame(tile, share, scene, own) {
        const part = Math.max(0, Math.min(1, (share - own.delay) / 0.6));
        const rest = (1 - part) ** 3;
        return {y: -scene.options.hoehe * rest, opacity: part};
    },
};
