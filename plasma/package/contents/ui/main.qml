// Launch Deck für KDE Plasma: Startmenü auf der Windows-Taste, als Effekt direkt in KWin.
// Hier liegen Zustand, Einstellungen, Programmliste und das Starten; gezeichnet wird in Deck.qml.
import QtCore
import QtQuick
import org.kde.kwin as KWin
import org.kde.plasma.plasma5support as P5
import "groups.js" as Groups

KWin.SceneEffect {
    id: effect

    property bool activated: false
    property real open: 0 // 0: Vollbild der Fläche, 1: Launch Deck ganz offen
    property int hero: 0 // Fläche, aus der es aufgeht und in die es sich schließt
    property var deckScreen: null

    property var apps: ({})
    property var pinned: []
    property var folders: []
    property var groups: []
    property string appsText: ""

    // Fenster je Programm: Kennung → [{window, index}], das oberste zuerst
    property var running: ({})
    property var ids: ({})
    property var orders: []

    readonly property var desktops: KWin.Workspace.desktops
    readonly property int current: Math.max(0, desktops.indexOf(KWin.Workspace.currentDesktop))
    readonly property int duration: 260

    property Settings settings: Settings {
        location: StandardPaths.writableLocation(StandardPaths.ConfigLocation) + "/launch-deckrc"
        property string groups: ""
        property string afterLaunch: "wechseln"
        property int curve: 50
        property int sideFade: 40
        property string size: "mittel"
        property bool loop: false
        property bool reverseScroll: false
        property bool showSearch: true
        property bool showControls: true
        property bool showLine: true
        property bool searchKeywords: true
        property int dashVisibility: 25
        property int pulseSpeed: 100
        property int pulseDots: 6
        property string colorBackground: "#14171c"
        property string colorSurface: "#21262d"
        property string colorBorder: "#454d58"
        property string colorAccent: "#3daee9"
        property string colorDots: "#b5e2fa"
        property string colorText: "#f2f4f6"
        property string colorMuted: "#a3adb8"
    }

    /** Text in der Systemsprache; Werte stehen als {name} im Text. */
    function tr(text, values) {
        let done = i18nd("launch-deck", text);
        for (const key in values ?? {})
            done = done.split(`{${key}}`).join(values[key]);
        return done;
    }

    function title(name) {
        const titles = {"Unsortiert": "Unsorted", "Kontakt & Büro": "Contact & Office", "Medien & Spiele": "Media & Games",
            "Entwickeln & Gestalten": "Develop & Design", "Werkzeuge": "Tools", "System": "System"};
        return titles[name] ? tr(titles[name]) : name;
    }

    function workspaceName(index) {
        return tr("Workspace {number}", {number: index + 1});
    }

    // ---------- Programme und Gruppen ----------
    P5.DataSource {
        id: shell
        engine: "executable"
        property var waiting: ({})
        onNewData: (command, data) => {
            const done = waiting[command];
            delete waiting[command];
            disconnectSource(command);
            done?.(data);
        }
        function run(command, done) {
            if (command in waiting)
                return;
            waiting[command] = done;
            connectSource(command);
        }
    }

    function quote(text) {
        return `'${text.replace(/'/g, "'\\''")}'`;
    }

    function readApps() {
        const script = decodeURIComponent(Qt.resolvedUrl("../code/apps.py").toString().replace(/^file:\/\//, ""));
        shell.run(`python3 ${quote(script)}`, data => {
            if (data["exit code"] !== 0) {
                console.warn("Launch Deck: Die Programmliste ist nicht lesbar:", data.stderr);
                return;
            }
            if (data.stdout === appsText)
                return;
            const read = JSON.parse(data.stdout);
            const found = {}, known = {};
            for (const app of read.apps) {
                found[app.id] = app;
                known[app.id.replace(/\.desktop$/, "").toLowerCase()] = app.id;
            }
            // Die Fensterklasse zählt nur, wenn kein Programm selbst so heißt
            for (const app of read.apps) {
                const name = app.wmclass.toLowerCase();
                if (name && !known[name])
                    known[name] = app.id;
            }
            appsText = data.stdout;
            ids = known;
            apps = found;
            pinned = read.pinned;
            regroup();
            readWindows();
        });
    }

    function regroup() {
        folders = Groups.load(settings.groups, apps);
        groups = Groups.visible(folders, apps, pinned);
    }

    function saveFolders(changed) {
        settings.groups = JSON.stringify(changed);
        settings.sync();
        regroup();
    }

    // ---------- Fenster ----------
    function appOf(window) {
        for (const name of [window.desktopFileName, window.resourceClass, window.resourceName]) {
            const id = ids[String(name ?? "").toLowerCase()];
            if (id)
                return id;
        }
        return "";
    }

    function isOrdinary(window) {
        return window && window.managed && (window.normalWindow || window.dialog) && !window.skipTaskbar;
    }

    function readWindows() {
        const found = {};
        for (const window of [...KWin.Workspace.stackingOrder].reverse()) {
            const id = isOrdinary(window) ? appOf(window) : "";
            if (!id)
                continue;
            const index = window.onAllDesktops ? current : desktops.indexOf(window.desktops[0]);
            (found[id] = found[id] ?? []).push({window, index});
        }
        running = found;
    }

    function windowOn(id, index) {
        return (running[id] ?? []).find(entry => entry.index === index || entry.window.onAllDesktops)?.window ?? null;
    }

    Timer {
        id: soon
        interval: 60
        onTriggered: effect.readWindows()
    }

    Connections {
        target: KWin.Workspace
        function onWindowAdded(window) {
            effect.place(window);
            soon.restart();
            // Manche Programme nennen ihren Namen erst kurz nach dem Fenster
            late.windows.push(window);
            late.restart();
        }
        function onWindowRemoved(window) {
            late.windows = late.windows.filter(other => other !== window);
            soon.restart();
        }
        function onDesktopsChanged() {
            soon.restart();
        }
        function onScreensChanged() {
            effect.shut();
        }
    }

    Timer {
        id: late
        property var windows: []
        interval: 300
        onTriggered: {
            const waiting = windows;
            windows = [];
            waiting.forEach(window => effect.place(window));
        }
    }

    /** Legt ein neues Fenster auf die Fläche, für die sein Programm hier gestartet wurde. */
    function place(window) {
        const now = Date.now();
        orders = orders.filter(order => now < order.until);
        if (!orders.length || !isOrdinary(window) || window.transient)
            return;
        const id = appOf(window);
        // Ein Fenster ohne bekanntes Programm gehört zum einzigen laufenden Start
        const order = orders.find(other => other.id === id) ?? (!id && orders.length === 1 ? orders[0] : null);
        if (!order || order.placed.includes(window.internalId))
            return;
        order.placed.push(window.internalId);
        order.until = Math.min(order.until, now + 3000); // weitere Fenster desselben Starts, etwa nach einem Startbild
        if (desktops.includes(order.desktop))
            window.desktops = [order.desktop];
        soon.restart();
    }

    // ---------- Starten ----------
    /** Öffnet ein Programm auf einer Fläche. Läuft es dort schon, geht es zu seinem Fenster. */
    function launch(id, index, stay) {
        const app = apps[id];
        const desktop = desktops[index];
        if (!app || !desktop)
            return;
        const there = windowOn(id, index);
        if (there) {
            leave(index, there);
            return;
        }
        const other = (running[id] ?? [])[0]?.window;
        if (other && app.single) {
            other.desktops = [desktop];
            soon.restart();
            if (!stay)
                leave(index, other);
            return;
        }
        orders = [...orders, {id, desktop, until: Date.now() + 30000, placed: []}];
        shell.run(`kstart --application ${quote(id.replace(/\.desktop$/, ""))} # ${Date.now()}`, data => {
            if (data["exit code"] !== 0)
                console.warn(`Launch Deck: ${id} startet nicht:`, data.stderr);
        });
        if (!stay)
            leave(index, null);
    }

    // ---------- Öffnen und Schließen ----------
    NumberAnimation {
        id: motion
        target: effect
        property: "open"
        duration: effect.duration
        easing.type: Easing.InOutQuad
        onFinished: {
            if (!effect.activated)
                effect.visible = false;
        }
    }

    function toggle() {
        if (activated)
            leave(current, null);
        else
            show();
    }

    function show() {
        motion.stop();
        readApps();
        readWindows();
        deckScreen = KWin.Workspace.activeScreen;
        hero = current;
        activated = true;
        visible = true;
        motion.to = 1;
        motion.start();
    }

    /** Oberstes Fenster einer Fläche, falls das aktive gerade woanders liegt, etwa nach „Hier bleiben“. */
    function topWindow(desktop) {
        const here = window => window && (window.onAllDesktops || window.desktops.includes(desktop));
        if (here(KWin.Workspace.activeWindow))
            return null;
        return [...KWin.Workspace.stackingOrder].reverse().find(window => isOrdinary(window) && !window.minimized && here(window)) ?? null;
    }

    /** Schließt das Launch Deck auf einer Fläche und holt dort ein Fenster nach vorn. */
    function leave(index, window) {
        if (!activated)
            return;
        activated = false;
        hero = index;
        if (desktops[index])
            KWin.Workspace.currentDesktop = desktops[index];
        const next = window ?? topWindow(desktops[index]);
        if (next) {
            next.minimized = false;
            KWin.Workspace.activeWindow = next;
        }
        motion.stop();
        motion.to = 0;
        motion.start();
    }

    /** Sofort zu, ohne Bewegung. */
    function shut() {
        motion.stop();
        activated = false;
        open = 0;
        visible = false;
    }

    KWin.ShortcutHandler {
        name: "Launch Deck"
        text: "Launch Deck"
        sequence: "Meta"
        onActivated: effect.toggle()
    }

    delegate: Rectangle {
        id: view
        readonly property bool primary: view.KWin.SceneView.screen === effect.deckScreen
        color: effect.settings.colorBackground
        focus: true

        // Auf weiteren Bildschirmen bleibt das gewohnte Bild, nur dunkler
        KWin.DesktopBackground {
            anchors.fill: parent
            visible: !view.primary
            opacity: 1 - 0.7 * effect.open
            desktop: KWin.Workspace.currentDesktop
            activity: KWin.Workspace.currentActivity
            outputName: view.KWin.SceneView.screen.name
        }
        Loader {
            anchors.fill: parent
            active: view.primary
            focus: true
            sourceComponent: Deck {
                fx: effect
                screen: view.KWin.SceneView.screen
                focus: true
            }
        }
    }

    Component.onCompleted: readApps()
}
