// Schieberegler der Fußzeile.
import QtQuick

Item {
    id: rail
    property var c
    property real value: 0
    signal moved(real value)
    width: 150
    height: 20
    Rectangle {
        anchors.verticalCenter: parent.verticalCenter
        width: parent.width
        height: 4
        color: rail.c.border
        Rectangle {
            width: parent.width * rail.value
            height: parent.height
            color: rail.c.accent
        }
    }
    Rectangle {
        x: rail.value * (parent.width - width)
        anchors.verticalCenter: parent.verticalCenter
        width: 15
        height: 15
        radius: 7.5
        color: rail.c.text
    }
    MouseArea {
        anchors.fill: parent
        function send(mouse) {
            rail.moved(Math.max(0, Math.min(1, (mouse.x - 7) / (width - 15))));
        }
        onPressed: mouse => send(mouse)
        onPositionChanged: mouse => send(mouse)
        onWheel: wheel => rail.moved(Math.max(0, Math.min(1, rail.value + Math.sign(wheel.angleDelta.y) * 0.05)))
    }
}
