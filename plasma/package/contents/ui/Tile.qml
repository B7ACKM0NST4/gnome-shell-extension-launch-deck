// Kachel eines Programms auf dem Halbrund.
import QtQuick
import org.kde.kirigami as Kirigami

Item {
    id: tile
    required property int index
    required property var modelData // {app, group}
    property var deck
    readonly property var app: modelData.app
    readonly property var group: modelData.group
    readonly property var spot: deck.spots[index] ?? {x: 0, y: 0, off: true}
    readonly property bool selected: deck.selected === index && deck.row === "apps"
    readonly property int where: (deck.fx.running[app.id] ?? [])[0]?.index ?? -1
    readonly property bool dark: group.color !== "" && deck.needsDarkText(group.color)

    property real cx: spot.x
    property real cy: spot.y
    property real present: spot.off ? 0 : 1
    Behavior on cx { enabled: tile.present > 0.02; NumberAnimation { duration: 260; easing.type: Easing.OutCubic } }
    Behavior on cy { enabled: tile.present > 0.02; NumberAnimation { duration: 260; easing.type: Easing.OutCubic } }
    Behavior on present { NumberAnimation { duration: 180 } }

    readonly property real way: deck.around(cx - deck.turned)
    readonly property real shown: Math.abs(way) * deck.g.t > deck.width * 0.8 ? 0
        : deck.fade(way * deck.g.step, 60, deck.g.half) * present * deck.seam(way) * (group.dim && !deck.query ? deck.fx.settings.dashVisibility / 100 : 1)
    readonly property matrix4x4 m: deck.pose({y0: deck.g.ringY, tilt: 13, angle: way * deck.g.step, radius: deck.g.R,
        y: (cy - (deck.rows - 1) / 2) * deck.g.t, scale: 1, px: width / 2, py: height / 2})

    // Trennstellen für lange Programmnamen, wie in deck.js
    function hyphenate(text) {
        return text.replace(/(Info|Lautstärke|Taschen|Schnell|System|Aktuali|sierungs|Maschinen|Netzwerk|Festplatten|belegungs|Dokumenten|Energie|Kinder|Start|Ton|Programm|Musik|Daten|Archiv|Bild|Erweite|Einstel|Verschlüs|Konfigu|konfigu|Aktualisie)(?=[a-zäöüß]{4})/g, '$1\u00ad');
    }

    width: deck.g.t
    height: deck.g.t
    visible: shown > 0.01
    opacity: shown * deck.fx.open
    transform: Matrix4x4 { matrix: tile.m }

    Rectangle {
        id: face
        anchors.centerIn: parent
        width: Math.round(parent.width * 0.9)
        height: width
        radius: 8
        antialiasing: true
        color: tile.group.color || (tile.selected ? tile.deck.c.surface : tile.deck.c.tile)
        border.width: tile.selected ? 2.4 : 1.2
        border.color: tile.selected ? tile.deck.c.accent : tile.deck.c.border

        Column {
            anchors.centerIn: parent
            width: parent.width - 8
            spacing: 4
            Kirigami.Icon {
                anchors.horizontalCenter: parent.horizontalCenter
                width: Math.round(tile.width * 0.38)
                height: width
                source: tile.app.icon
                fallback: "application-x-executable"
            }
            Rectangle {
                width: parent.width
                height: label.implicitHeight + 2
                antialiasing: true
                color: tile.selected ? tile.deck.c.accent : "transparent"
                Text {
                    id: label
                    anchors.centerIn: parent
                    width: parent.width - 8
                    text: tile.hyphenate(tile.app.name)
                    color: tile.selected || tile.dark ? tile.deck.c.background : tile.deck.c.text
                    font.pointSize: 10
                    font.bold: tile.selected
                    horizontalAlignment: Text.AlignHCenter
                    wrapMode: Text.Wrap
                    elide: Text.ElideRight
                    maximumLineCount: 2
                }
            }
        }
        // Nummer der Fläche, auf der das Programm läuft
        Rectangle {
            anchors.top: parent.top
            anchors.right: parent.right
            visible: tile.where >= 0
            width: badge.implicitWidth + 14
            height: badge.implicitHeight
            topRightRadius: 7
            antialiasing: true
            color: tile.selected ? tile.deck.c.accent : tile.deck.c.border
            Text {
                id: badge
                anchors.centerIn: parent
                text: tile.where + 1
                color: tile.selected ? tile.deck.c.background : tile.deck.c.text
                font.pointSize: 9.5
                font.bold: true
            }
        }
        MouseArea {
            anchors.fill: parent
            acceptedButtons: Qt.LeftButton | Qt.MiddleButton | Qt.RightButton
            hoverEnabled: true
            onPositionChanged: tile.deck.hover(tile.index)
            onClicked: mouse => {
                tile.deck.select(tile.index);
                if (mouse.button === Qt.RightButton)
                    tile.deck.appMenu(tile.app, tile.group);
                else if (mouse.button === Qt.MiddleButton)
                    tile.deck.fx.launch(tile.app.id, tile.deck.aim, false);
                else
                    tile.deck.fx.launch(tile.app.id, tile.deck.aim, tile.deck.stays(mouse.modifiers));
            }
        }
    }
}
