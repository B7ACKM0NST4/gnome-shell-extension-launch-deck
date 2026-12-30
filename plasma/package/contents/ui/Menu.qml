// Einfaches Menü an der Mausstelle. entries: [{text, action}], [{title}], [{note}] oder [{colors, now, action}].
import QtQuick

Rectangle {
    id: menu
    property var c
    property var entries: []
    signal done
    width: Math.max(230, list.implicitWidth + 12)
    height: list.implicitHeight + 12
    color: c.background
    border.color: c.accent
    MouseArea { anchors.fill: parent; acceptedButtons: Qt.AllButtons }
    Column {
        id: list
        x: 6
        y: 6
        Repeater {
            model: menu.entries
            Loader {
                id: slot
                required property var modelData
                sourceComponent: modelData.colors ? swatches : modelData.action ? button : heading
                Component {
                    id: heading
                    Text {
                        text: slot.modelData.title ?? slot.modelData.note
                        color: menu.c.muted
                        font.pointSize: slot.modelData.title ? 10 : 9
                        leftPadding: 10
                        rightPadding: 10
                        topPadding: slot.modelData.title ? 4 : 0
                        bottomPadding: slot.modelData.title ? 8 : 5
                    }
                }
                Component {
                    id: button
                    Rectangle {
                        implicitWidth: caption.implicitWidth
                        implicitHeight: caption.implicitHeight
                        width: menu.width - 12
                        color: area.containsMouse ? menu.c.accent : "transparent"
                        Text {
                            id: caption
                            text: slot.modelData.text
                            color: area.containsMouse ? menu.c.background : menu.c.text
                            font.pointSize: 11
                            leftPadding: 10
                            rightPadding: 10
                            topPadding: 6
                            bottomPadding: 6
                        }
                        MouseArea {
                            id: area
                            anchors.fill: parent
                            hoverEnabled: true
                            onClicked: {
                                const {action} = slot.modelData;
                                menu.done();
                                action();
                            }
                        }
                    }
                }
                Component {
                    id: swatches
                    Grid {
                        columns: 6
                        spacing: 6
                        leftPadding: 10
                        rightPadding: 10
                        bottomPadding: 6
                        Repeater {
                            model: slot.modelData.colors
                            Rectangle {
                                id: swatch
                                required property string modelData
                                width: 28
                                height: 28
                                radius: 5
                                color: modelData || "transparent"
                                border.width: 2
                                border.color: slot.modelData.now === modelData ? menu.c.accent : menu.c.border
                                Text {
                                    anchors.centerIn: parent
                                    visible: !swatch.modelData
                                    text: "×"
                                    color: menu.c.text
                                }
                                MouseArea {
                                    anchors.fill: parent
                                    onClicked: {
                                        const {action} = slot.modelData;
                                        menu.done();
                                        action(swatch.modelData);
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
