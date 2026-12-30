// Eine Arbeitsfläche im Bogen: Hintergrund, Fenster und Rahmen in voller Bildschirmgröße, verkleinert durch die Matrix.
import QtQuick
import org.kde.kwin as KWin

Item {
    id: plate
    required property int index
    required property var modelData
    property var deck
    readonly property bool aimed: deck.aim === index
    readonly property bool isHero: deck.fx.hero === index
    readonly property real open: deck.fx.open
    readonly property real angle: (index - deck.arcTurned) * deck.g.pstep
    readonly property real shown: deck.fade(angle, 64, aimed ? Infinity : deck.outer)
    readonly property real scaling: isHero ? deck.lerp(1, deck.g.pw / width, open) : deck.g.pw / width
    readonly property real line: 1 / scaling // ein Bildschirmpixel
    readonly property matrix4x4 m: {
        const turn = isHero ? angle * open : angle;
        const away = isHero ? open : 1;
        return deck.pose({y0: isHero ? deck.lerp(height / 2, deck.g.arcY, open) : deck.g.arcY, tilt: -5 * open, angle: turn, side: angle, away,
            radius: deck.g.WR, y: 0, scale: scaling, px: width / 2, py: height / 2, lean: isHero ? Math.sin(Math.PI * open) * 16 : 0});
    }
    width: deck.width
    height: deck.height
    z: isHero && open < 1 ? 1 : 0
    visible: shown > 0.01 && (isHero || open > 0.05)
    opacity: isHero && open < 1 ? 1 : open * shown
    transform: Matrix4x4 { matrix: plate.m }

    Rectangle {
        anchors.fill: parent
        color: "black"
    }
    Item {
        id: body
        anchors.fill: parent
        clip: true
        opacity: plate.aimed || (plate.isHero && plate.open < 1) ? 1 : 0.67
        KWin.DesktopBackground {
            anchors.fill: parent
            desktop: plate.modelData
            activity: KWin.Workspace.currentActivity
            outputName: plate.deck.screen.name
        }
        Repeater {
            model: KWin.WindowModel {}
            KWin.WindowThumbnail {
                required property var model
                readonly property var window: model.window
                readonly property bool panel: window.dock
                wId: window.internalId
                x: window.x - plate.deck.screen.geometry.x
                y: window.y - plate.deck.screen.geometry.y
                z: window.stackingOrder
                width: window.width
                height: window.height
                // Die Leiste blendet nur beim Auf- und Zugehen über
                opacity: panel ? 1 - plate.open : 1
                visible: !window.minimized && !window.hidden && window.output === plate.deck.screen
                    && (panel ? plate.isHero && plate.open < 1 : (window.normalWindow || window.dialog) && !window.skipTaskbar)
                    && (window.onAllDesktops || window.desktops.includes(plate.modelData))
            }
        }
    }
    Rectangle {
        anchors.fill: parent
        anchors.margins: -border.width / 2
        color: "transparent"
        antialiasing: true
        opacity: plate.isHero ? plate.open ** 4 : 1
        border.width: (plate.aimed ? 4 : 3) * plate.line
        border.color: plate.aimed ? plate.deck.c.accent : plate.deck.c.border
    }
    MouseArea {
        anchors.fill: parent
        acceptedButtons: Qt.LeftButton | Qt.RightButton
        onClicked: mouse => {
            if (mouse.button === Qt.RightButton)
                plate.deck.plateMenu(plate.index);
            else
                plate.deck.pinTo(plate.index);
        }
        onDoubleClicked: plate.deck.fx.leave(plate.index, null)
    }

    // Name über der linken oberen Ecke
    Rectangle {
        transformOrigin: Item.BottomLeft
        scale: plate.line
        x: -plate.line * 2
        y: -height - 4 * plate.line
        width: name.implicitWidth + 20
        height: name.implicitHeight + 2
        antialiasing: true
        opacity: plate.open ** 2
        color: plate.aimed ? plate.deck.c.accent : plate.deck.c.surface
        Text {
            id: name
            anchors.centerIn: parent
            text: plate.deck.fx.workspaceName(plate.index)
            color: plate.aimed ? plate.deck.c.background : plate.index === plate.deck.fx.current ? plate.deck.c.text : plate.deck.c.muted
            font.pointSize: 11
            font.bold: true
        }
    }
}
