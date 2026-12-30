// Oberfläche des Launch Decks: oben die Arbeitsflächen im Bogen, unten die Programme auf einem drehbaren Halbrund.
// Maße und Verhalten sind aus src/lib/deck.js übertragen.
import QtQuick
import org.kde.kirigami as Kirigami
import org.kde.kwin as KWin
import "groups.js" as Groups

Item {
    id: deck

    readonly property var self: deck // in Unterteilen heißt deck schon deren eigene Eigenschaft
    required property var fx
    required property var screen
    readonly property var settings: fx.settings
    readonly property int rows: 4
    readonly property real eyeDistance: 1300

    readonly property var c: ({
        background: settings.colorBackground, surface: settings.colorSurface, border: settings.colorBorder, accent: settings.colorAccent,
        dots: settings.colorDots, text: settings.colorText, muted: settings.colorMuted,
        tile: Qt.tint(settings.colorBackground, Qt.alpha(settings.colorSurface, 0.55)), bottom: Qt.tint(settings.colorSurface, Qt.alpha(settings.colorAccent, 0.09)),
    })

    // ---------- Rechnen ----------
    function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
    function lerp(a, b, share) { return a + (b - a) * share; }
    function rad(degrees) { return degrees * Math.PI / 180; }
    readonly property real ringLength: !query && settings.loop ? layout.length : 0
    function around(way) { return ringLength ? way - Math.round(way / ringLength) * ringLength : way; }
    function seam(way) { return ringLength ? clamp(ringLength / 2 - Math.abs(way), 0, 1) : 1; }

    function luminance(color) {
        const part = value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        const read = Qt.color(color);
        return 0.2126 * part(read.r) + 0.7152 * part(read.g) + 0.0722 * part(read.b);
    }
    function needsDarkText(color) {
        const contrast = other => {
            const pair = [luminance(color), luminance(other)].sort((a, b) => b - a);
            return (pair[0] + 0.05) / (pair[1] + 0.05);
        };
        return contrast(c.background) > contrast(c.text);
    }

    /** Maße für diesen Bildschirm, siehe _measure() in deck.js. */
    readonly property var g: {
        const W = Math.max(width, 640), H = Math.max(height, 400), curve = settings.curve, count = fx.desktops.length;
        const bend = 50 / Math.max(curve, 0.8), far = clamp((curve - 100) / 100, 0, 1), reach = 1 + far / 2;
        const t = Math.round(Math.min(W / 5.4, H * 0.445 / rows, 180) * ({klein: 0.8, gross: 1.06}[settings.size] ?? 1));
        const wide = Math.max(640, W * 0.62) * Math.max(bend, 0.5);
        const step = Math.max(t / wide, lerp(t / wide, rad(18), far));
        const R = t / step;
        let pw = Math.min(Math.max(W / 8.7, 170), H * 0.19 * W / H), pstep, WR;
        const fit = count * pw * 1.13 < W * 0.92, turn = 0.1 * (1 - far);
        const bow = () => {
            const flat = pw * 1.13 / (Math.max(700, W * 1.05) * Math.max(bend, 0.5));
            pstep = Math.max(flat, lerp(flat, fit ? Math.min(rad(36), Math.PI / count) : rad(30), far));
            WR = pw * 1.13 / pstep;
        };
        bow();
        const sticksOut = () => {
            const angle = Math.min(Math.PI / 2, ((count - 1) * (0.5 + turn / 2) + 0.5) * pstep);
            const z = WR * (1 - Math.cos(angle)), near = eyeDistance / (eyeDistance - z);
            const top = H * 0.42 + (z * Math.sin(rad(5)) - H * 0.245 - pw * H / W / 2 - 28) * near;
            return WR * Math.sin(angle) * near > W / 2 - 8 || top < 4;
        };
        while (fit && pw > 130 && sticksOut()) {
            pw *= 0.97;
            bow();
        }
        let half = 0.1;
        while (half < 60 * reach && R * Math.sin(rad(half)) * eyeDistance / (eyeDistance - R * (1 - Math.cos(rad(half)))) < W / 2)
            half += 0.1;
        const V = Math.max(3, Math.min(W / t - 2, 11, Math.PI / 2 * reach * R / t));
        return {reach, turn, degrees: Math.round(half * 2), half: rad(half), W, H, t, R, WR, V, pw, step, pstep, fit, count,
            ringY: H * 0.635, arcY: H * 0.175, sayY: H * 0.3, lineY: H * 0.338};
    }

    /**
     * Lage auf dem Zylinder samt Perspektive als eine Matrix. Das Auge steht innen, darum kommen die Seiten nach vorn.
     * y0: Höhe der Achse, tilt: Neigung des Zylinders, angle: Winkel, px und py: Punkt der Fläche, der dort liegt.
     * side und away braucht nur die Fläche, die gerade aus dem Vollbild kommt; lean kippt sie nach hinten.
     */
    function pose({y0, tilt, angle, side = angle, away = 1, radius, y, scale, px, py, lean = 0}) {
        const lean0 = rad(lean), tilt0 = rad(tilt), D = eyeDistance, Cx = width / 2, Cy = height * 0.42;
        const turn = ([vx, vy, vz]) => [vx, vy * Math.cos(tilt0) - vz * Math.sin(tilt0), vz * Math.cos(tilt0) + vy * Math.sin(tilt0)];
        const place = turn([radius * Math.sin(side) * away, y, radius * (1 - Math.cos(side)) * away]);
        const U = turn([Math.cos(angle) * scale, 0, Math.sin(angle) * scale]);
        const V = turn([-Math.sin(angle) * Math.sin(lean0) * scale, Math.cos(lean0) * scale, Math.cos(angle) * Math.sin(lean0) * scale]);
        const X = Cx + place[0] - px * U[0] - py * V[0], Y = y0 + place[1] - px * U[1] - py * V[1], Z = place[2] - px * U[2] - py * V[2];
        return Qt.matrix4x4(
            U[0] - Cx * U[2] / D, V[0] - Cx * V[2] / D, 0, X - Cx * Z / D,
            U[1] - Cy * U[2] / D, V[1] - Cy * V[2] / D, 0, Y - Cy * Z / D,
            0, 0, 1, 0,
            -U[2] / D, -V[2] / D, 0, 1 - Z / D);
    }

    function project(matrix, x, y) {
        const w = matrix.m41 * x + matrix.m42 * y + matrix.m44;
        return Qt.point((matrix.m11 * x + matrix.m12 * y + matrix.m14) / w, (matrix.m21 * x + matrix.m22 * y + matrix.m24) / w);
    }

    /** Zu den Seiten hin durchsichtiger, am Ende des Bogens ganz verschwunden. */
    function fade(angle, end, span) {
        const veil = settings.sideFade / 100;
        return clamp((rad(end * g.reach) - Math.abs(angle)) / rad(1.5), 0, 1) * (1 - veil * Math.min(1, Math.abs(angle) / span) ** 1.5);
    }

    // ---------- Aufteilung ----------
    readonly property var groups: fx.groups
    readonly property var layout: {
        const tiles = [], blocks = [];
        let x = 0;
        groups.forEach((group, index) => {
            const count = group.ids.length, cols = Math.max(3, Math.ceil(count / rows));
            const top = Math.min(0.5, (rows - Math.ceil(count / cols)) / 2);
            blocks.push({group, index, x0: x, cols, mid: x + (cols - 1) / 2, top});
            group.ids.forEach((id, i) => tiles.push({app: fx.apps[id], group, index, x: x + i % cols, y: top + Math.floor(i / cols)}));
            x += cols + 1;
        });
        return {tiles, blocks, length: x};
    }
    readonly property string query: entry.text.trim().toLowerCase()

    /** Trefferliste: zuerst Namen, danach die Suchbegriffe der Programme. */
    readonly property var hits: {
        if (!query)
            return [];
        const rank = ({app}) => {
            const name = app.name.toLowerCase();
            const words = () => app.words.some(word => word.startsWith(query) || word.split(/\s+/).some(part => part.startsWith(query)));
            return name.startsWith(query) ? 0 : name.includes(query) ? 1 : settings.searchKeywords && words() ? 2 : 3;
        };
        return layout.tiles.map((tile, index) => ({index, rank: rank(tile)})).filter(hit => hit.rank < 3)
            .sort((a, b) => a.rank - b.rank || a.index - b.index).slice(0, 20).map(hit => hit.index);
    }
    readonly property var spots: {
        if (!query)
            return layout.tiles.map(({x, y}) => ({x, y, off: false}));
        const placed = layout.tiles.map(({x, y}) => ({x, y, off: true}));
        const cols = clamp(Math.ceil(Math.sqrt(hits.length * 1.6)), 1, Math.min(7, Math.floor(g.V) + 1));
        const top = (rows - Math.ceil(hits.length / cols)) / 2;
        hits.forEach((index, i) => (placed[index] = {x: i % cols - (cols - 1) / 2, y: top + Math.floor(i / cols), off: false}));
        return placed;
    }

    // ---------- Zustand ----------
    property int group: 0
    property int selected: -1
    property string row: "apps"
    property int pin: -1
    property real goal: 0
    property real turned: goal
    property bool dragging: false
    Behavior on turned {
        id: turning
        enabled: !deck.dragging && deck.fx.open > 0
        NumberAnimation { duration: 320; easing.type: Easing.OutCubic }
    }
    readonly property var lead: selected >= 0 ? layout.tiles[selected] ?? null : null
    readonly property int aim: {
        if (pin >= 0)
            return Math.min(pin, g.count - 1);
        const windows = lead && row === "apps" ? fx.running[lead.app.id] ?? [] : [];
        return windows.length && windows[0].index >= 0 ? windows[0].index : fx.current;
    }
    readonly property real middle: (g.count - 1) / 2
    property real arcTurned: g.fit ? middle + (aim - middle) * g.turn : aim
    Behavior on arcTurned {
        enabled: deck.fx.open > 0
        NumberAnimation { duration: 320; easing.type: Easing.OutCubic }
    }
    readonly property real outer: Math.min(rad(64 * g.reach), g.count / 2 * g.pstep)
    property string news: "" // kurze Meldung statt des Hinweises

    onQueryChanged: {
        row = "apps";
        news = "";
        if (query) {
            goal = 0;
            selected = hits[0] ?? -1;
        } else {
            turnTo(group);
            selected = layout.tiles.findIndex(tile => tile.index === group);
        }
    }
    // Nach dem Umräumen bleibt die Auswahl in der Nähe
    onLayoutChanged: {
        if (query)
            return;
        turnTo(group);
        if (!layout.tiles[selected] || layout.tiles[selected].index !== group)
            selected = layout.tiles.findIndex(tile => tile.index === group);
    }

    function span(block) {
        const slack = Math.max(0, (block.cols - g.V) / 2);
        return [block.mid - slack, block.mid + slack];
    }

    function setGoal(at) {
        // Bei endlosen Gruppen springt der Stand unsichtbar um ganze Umläufe, damit der Weg kurz bleibt
        const jump = turned + around(at - turned);
        if (ringLength && Math.abs(jump - at) > 0.01) {
            turning.enabled = false;
            turned = turned + at - jump;
            turning.enabled = Qt.binding(() => !deck.dragging && deck.fx.open > 0);
        }
        goal = at;
        turned = at;
    }

    function turnTo(index, at) {
        if (!layout.blocks.length) {
            setGoal(0);
            return;
        }
        group = clamp(index, 0, layout.blocks.length - 1);
        const [min, max] = span(layout.blocks[group]);
        setGoal(clamp(at ?? layout.blocks[group].mid, min, max));
    }

    function stepGroup(direction) {
        const count = layout.blocks.length;
        if (query || !count)
            return;
        const [min, max] = span(layout.blocks[group]);
        if (direction > 0 && goal < max - 0.1)
            setGoal(Math.min(max, goal + g.V * 0.8));
        else if (direction < 0 && goal > min + 0.1)
            setGoal(Math.max(min, goal - g.V * 0.8));
        else if (layout.blocks[group + direction] || ringLength)
            turnTo((group + direction + count) % count, -direction * Infinity);
        selectNear();
    }

    /** Nach dem Loslassen auf der nächstgelegenen Gruppe einrasten. */
    function settle() {
        const distance = block => Math.max(0, Math.abs(around(goal - block.mid)) - (block.cols - 1) / 2);
        const best = layout.blocks.reduce((a, b) => distance(b) < distance(a) ? b : a, layout.blocks[0]);
        if (best)
            turnTo(best.index, best.mid + around(goal - best.mid));
        selectNear();
    }

    function selectNear() {
        if (query || (lead && Math.abs(around(lead.x - goal)) <= g.V / 2 + 0.6 && lead.index === group))
            return;
        let best = -1, bestScore = Infinity;
        layout.tiles.forEach((tile, i) => {
            const score = Math.abs(tile.x - goal) + tile.y * 0.01;
            // Einzeln zuweisen: [a, b] = […] geht in der QML-Engine bei äußeren Variablen verloren
            if (tile.index === group && score < bestScore) {
                best = i;
                bestScore = score;
            }
        });
        selected = best;
        row = "apps";
    }

    function select(index) {
        selected = index;
        row = "apps";
    }

    // Die Maus wählt aus, sobald sie sich wirklich bewegt; eine Kachel, die unter ihr hindurchgleitet, zählt nicht
    property point mouseAt: Qt.point(-1, -1)
    function hover(index) {
        const now = KWin.Workspace.cursorPos;
        if (menu.visible || (mouseAt.x === now.x && mouseAt.y === now.y))
            return;
        mouseAt = Qt.point(now.x, now.y);
        select(index);
    }

    function pinTo(index) {
        pin = index < 0 ? -1 : clamp(index, 0, g.count - 1);
    }

    function stays(modifiers) {
        return (settings.afterLaunch === "bleiben") !== ((modifiers & Qt.ShiftModifier) !== 0);
    }

    function moveSelection(dx, dy) {
        if (row === "flaechen") {
            if (dx)
                pinTo(aim + dx);
            else if (dy > 0)
                row = "apps";
            return;
        }
        if (!lead) {
            if (dx)
                stepGroup(dx);
            return;
        }
        const from = spots[selected];
        let best = -1, bestScore = Infinity;
        spots.forEach((spot, i) => {
            if (spot.off || i === selected)
                return;
            const way = around(spot.x - from.x), down = spot.y - from.y;
            const along = way * dx + down * dy, aside = Math.abs(way * dy) + Math.abs(down * dx), score = along + aside * 2.5;
            // Einzeln zuweisen: [a, b] = […] geht in der QML-Engine bei äußeren Variablen verloren
            if (along >= 0.4 && !(dy && aside > 1.6) && score < bestScore) {
                best = i;
                bestScore = score;
            }
        });
        if (best >= 0) {
            selected = best;
            if (!query)
                turnTo(layout.tiles[best].index, spots[best].x);
        } else if (dy < 0) {
            pin = aim;
            row = "flaechen";
        }
    }

    // ---------- Menüs ----------
    function openMenu(entries) {
        const here = KWin.Workspace.cursorPos;
        menu.entries = entries;
        menu.at = Qt.point(here.x - screen.geometry.x, here.y - screen.geometry.y);
        menu.visible = true;
    }

    function folder(name) {
        return fx.folders.find(other => other.name === name);
    }

    function appMenu(app, from) {
        const say = name => (news = fx.tr("{what}: now in “{name}”", {what: app.name, name: fx.title(name)}));
        const entries = [];
        if (from.favorites) {
            entries.push({text: fx.tr("Remove from “{name}”", {name: fx.title(from.name)}), action: () => {
                fx.saveFolders(Groups.unstar(fx.folders, app.id, fx.pinned));
                news = fx.tr("{what}: no longer in “{name}”", {what: app.name, name: fx.title(from.name)});
            }});
        }
        entries.push({title: fx.tr("Move {what} to", {what: app.name})});
        for (const {name, hidden} of fx.folders) {
            if (hidden || name === from.name)
                continue;
            entries.push({text: fx.title(name), action: () => {
                fx.saveFolders(Groups.move(fx.folders, app.id, name, fx.pinned));
                say(name);
            }});
        }
        entries.push({text: fx.tr("New folder …"), action: () => newFolder(app.id)});
        openMenu(entries);
    }

    function newFolder(id) {
        const folders = fx.folders;
        const name = Groups.add(folders, fx.tr("New folder"));
        fx.saveFolders(id ? Groups.move(folders, id, name, fx.pinned) : folders);
        const block = layout.blocks.find(other => other.group.name === name);
        if (block)
            turnTo(block.index);
        rename(name);
    }

    function dashEntries() {
        const dash = fx.folders.find(({favorites}) => favorites);
        if (!dash)
            return [];
        const values = {name: fx.title(dash.name), percent: settings.dashVisibility};
        const entry = (text, state) => ({text: fx.tr(text, values), action: () => {
            Object.assign(dash, state);
            fx.saveFolders(fx.folders);
        }});
        if (dash.hidden)
            return [entry("Show {name}", {hidden: false})];
        return [dash.dim ? entry("Show {name} fully", {dim: false}) : entry("Dim {name} to {percent} %", {dim: true}), entry("Hide {name}", {hidden: true})];
    }

    function groupMenu(name) {
        const stored = folder(name);
        const fixed = name === Groups.NEW_GROUP;
        const entries = [{title: fx.title(name)}];
        if (!fixed)
            entries.push({text: fx.tr("Rename"), action: () => rename(name)});
        entries.push({text: fx.tr("New folder …"), action: () => newFolder("")});
        if (stored.favorites || fx.folders.some(other => other.favorites && other.hidden))
            entries.push(...dashEntries());
        entries.push({title: fx.tr("Background color")}, {colors: ["", ...Groups.FOLDER_COLORS], now: stored.color, action: color => {
            stored.color = color;
            fx.saveFolders(fx.folders);
        }});
        if (!stored.favorites && !fixed)
            entries.push({text: fx.tr("Delete folder"), action: () => confirmDelete(name)});
        openMenu(entries);
    }

    function confirmDelete(name) {
        openMenu([{title: fx.tr("Delete “{name}”?", {name: fx.title(name)})},
            {note: folder(name).apps.length ? fx.tr("Its apps go to “Unsorted”.") : fx.tr("The folder is empty.")},
            {text: fx.tr("Delete"), action: () => {
                fx.saveFolders(Groups.remove(fx.folders, name));
                news = fx.tr("Folder “{name}” deleted", {name: fx.title(name)});
            }},
            {text: fx.tr("Cancel"), action: () => {}}]);
    }

    /** Rechtsklick auf eine Arbeitsfläche; die letzte bleibt immer. */
    function plateMenu(index) {
        if (g.count < 2)
            return;
        openMenu([{title: fx.workspaceName(index)}, {text: fx.tr("Delete"), action: () => {
            pin = -1;
            KWin.Workspace.removeDesktop(fx.desktops[index]);
        }}]);
    }

    function rename(name) {
        renamer.folderName = name;
        renamer.problem = "";
        field.text = fx.title(name);
        renamer.visible = true;
        field.forceActiveFocus();
        field.selectAll();
    }

    function endRename(keep) {
        const wanted = field.text.trim(), stored = folder(renamer.folderName);
        if (keep && stored && wanted !== fx.title(stored.name)) {
            if (!wanted || fx.folders.some(other => other !== stored && (other.name === wanted || fx.title(other.name) === wanted))) {
                renamer.problem = wanted ? fx.tr("“{name}” already exists.", {name: wanted}) : fx.tr("The folder needs a name.");
                return;
            }
            stored.name = wanted.slice(0, 40);
            fx.saveFolders(fx.folders);
        }
        renamer.visible = false;
        entry.forceActiveFocus();
    }

    // ---------- Tasten ----------
    function key(event) {
        event.accepted = true;
        if (menu.visible) {
            menu.visible = false;
            if (event.key === Qt.Key_Escape)
                return;
        }
        if (event.modifiers & (Qt.ControlModifier | Qt.AltModifier | Qt.MetaModifier)) {
            event.accepted = false;
            return;
        }
        if (event.key >= Qt.Key_1 && event.key <= Qt.Key_9 && event.key - Qt.Key_1 < g.count) {
            const wanted = event.key - Qt.Key_1;
            pinTo(pin === wanted ? -1 : wanted);
            return;
        }
        switch (event.key) {
        case Qt.Key_Left: moveSelection(-1, 0); break;
        case Qt.Key_Right: moveSelection(1, 0); break;
        case Qt.Key_Up: moveSelection(0, -1); break;
        case Qt.Key_Down: moveSelection(0, 1); break;
        case Qt.Key_PageDown: stepGroup(1); break;
        case Qt.Key_PageUp: stepGroup(-1); break;
        case Qt.Key_Tab:
        case Qt.Key_Backtab: break;
        case Qt.Key_F2:
            if (!query && groups[group] && groups[group].name !== Groups.NEW_GROUP)
                rename(groups[group].name);
            break;
        case Qt.Key_Return:
        case Qt.Key_Enter:
            if (row === "flaechen")
                fx.leave(aim, null);
            else if (lead)
                fx.launch(lead.app.id, aim, stays(event.modifiers));
            break;
        case Qt.Key_Escape:
            if (entry.text)
                entry.text = "";
            else
                fx.leave(fx.current, null);
            break;
        default:
            event.accepted = false;
        }
    }

    Component.onCompleted: {
        turnTo(0);
        selected = layout.tiles.findIndex(tile => tile.index === 0);
        entry.forceActiveFocus();
    }

    // ---------- Bild ----------
    Rectangle {
        anchors.fill: parent
        gradient: Gradient {
            GradientStop { position: 0; color: deck.c.background }
            GradientStop { position: 1; color: deck.c.bottom }
        }
    }
    MouseArea {
        anchors.fill: parent
        acceptedButtons: Qt.LeftButton | Qt.RightButton
        property real from: 0
        property real start: 0
        onPressed: mouse => {
            from = mouse.x;
            start = deck.goal;
        }
        onPositionChanged: mouse => {
            if (!(pressedButtons & Qt.LeftButton) || deck.query || (!deck.dragging && Math.abs(mouse.x - from) < 8))
                return;
            deck.dragging = true;
            deck.goal = start - (mouse.x - from) / deck.g.t;
            deck.turned = deck.goal;
        }
        onReleased: {
            if (deck.dragging) {
                deck.dragging = false;
                deck.settle();
            }
        }
        onClicked: mouse => {
            if (mouse.button === Qt.RightButton && deck.dashEntries().length)
                deck.openMenu(deck.dashEntries());
        }
    }

    // Leitung vom Programm zur Fläche, hinter den Kacheln
    Item {
        id: beam
        readonly property var from: { void tiles.count; return deck.selected >= 0 ? tiles.itemAt(deck.selected) : null; }
        readonly property var to: { void plates.count; return plates.itemAt(deck.aim); }
        readonly property var path: {
            if (!from || !to || !from.visible || deck.row !== "apps" || !deck.settings.showLine)
                return [];
            const a = deck.project(from.m, from.width / 2, from.height * 0.05), b = deck.project(to.m, to.width / 2, to.height);
            const height = a.y < deck.g.lineY + 8 ? Math.max(a.y, b.y) : deck.g.lineY;
            return [[a.x, Math.max(a.y, height)], [a.x, height], [b.x, height], [b.x, Math.min(b.y, height)]].map(([x, y]) => [Math.round(x), Math.round(y)]);
        }
        visible: path.length > 0 && deck.fx.open === 1
        property real pulse: 0
        FrameAnimation {
            running: beam.visible && deck.settings.pulseDots > 0 && deck.settings.pulseSpeed > 0
            onTriggered: beam.pulse = (beam.pulse + Math.min(0.1, frameTime) * 0.6 * deck.settings.pulseSpeed / 100) % 1
        }
        Repeater {
            model: 3
            Rectangle {
                required property int index
                readonly property var a: beam.path[index] ?? [0, 0]
                readonly property var b: beam.path[index + 1] ?? [0, 0]
                x: Math.min(a[0], b[0]) - 1
                y: Math.min(a[1], b[1]) - 1
                width: Math.abs(a[0] - b[0]) + 2
                height: Math.abs(a[1] - b[1]) + 2
                color: deck.c.accent
            }
        }
        Repeater {
            model: deck.settings.pulseDots
            Rectangle {
                required property int index
                readonly property var at: {
                    if (!beam.path.length)
                        return [0, 0];
                    const parts = [0, 1, 2].map(i => Math.abs(beam.path[i + 1][0] - beam.path[i][0]) + Math.abs(beam.path[i + 1][1] - beam.path[i][1]));
                    let way = (beam.pulse + index / deck.settings.pulseDots) % 1 * (parts[0] + parts[1] + parts[2]), part = 0;
                    while (part < 2 && way > parts[part])
                        way -= parts[part++];
                    const share = parts[part] ? Math.min(1, way / parts[part]) : 0;
                    return [0, 1].map(i => deck.lerp(beam.path[part][i], beam.path[part + 1][i], share));
                }
                x: at[0] - 3
                y: at[1] - 3
                width: 6
                height: 6
                radius: 3
                color: deck.c.dots
            }
        }
    }

    Repeater {
        id: tiles
        model: deck.layout.tiles
        Tile { deck: self }
    }

    // Namen der Gruppen mit Zahnrad
    Repeater {
        model: deck.layout.blocks
        Item {
            id: head
            required property var modelData
            readonly property var group: modelData.group
            readonly property real way: deck.around(modelData.x0 - 0.45 - deck.turned)
            readonly property real shown: deck.query || Math.abs(way) * deck.g.t > deck.width * 0.8 ? 0
                : deck.fade(way * deck.g.step, 56, deck.g.half) * deck.seam(way) * (group.dim ? deck.settings.dashVisibility / 100 : 1)
            readonly property bool dark: group.color !== "" && deck.needsDarkText(group.color)
            width: caption.implicitWidth + 22
            height: caption.implicitHeight + 2
            visible: shown > 0.01
            opacity: shown * deck.fx.open
            transform: Matrix4x4 {
                matrix: deck.pose({y0: deck.g.ringY, tilt: 13, angle: head.way * deck.g.step, radius: deck.g.R,
                    y: (head.modelData.top - deck.rows / 2) * deck.g.t - head.height / 2 - 2, scale: 1, px: 0, py: head.height / 2})
            }
            Rectangle {
                anchors.fill: parent
                antialiasing: true
                color: head.group.color || deck.c.surface
                Rectangle { width: 4; height: parent.height; color: deck.c.accent; antialiasing: true }
            }
            Text {
                id: caption
                x: 13
                y: 1
                text: deck.fx.title(head.group.name)
                color: head.dark ? deck.c.background : deck.c.text
                font.pointSize: 15
                font.bold: true
            }
            Kirigami.Icon {
                x: -30
                anchors.verticalCenter: parent.verticalCenter
                width: 20
                height: 20
                visible: deck.settings.showControls
                source: "configure"
                isMask: true
                color: gear.containsMouse ? deck.c.accent : deck.c.muted
                MouseArea {
                    id: gear
                    anchors.fill: parent
                    anchors.margins: -6
                    hoverEnabled: true
                    onClicked: deck.groupMenu(head.group.name)
                }
            }
            MouseArea {
                anchors.fill: parent
                acceptedButtons: Qt.LeftButton | Qt.RightButton
                onClicked: mouse => mouse.button === Qt.RightButton ? deck.groupMenu(head.group.name) : deck.turnTo(head.modelData.index)
                onDoubleClicked: head.group.name !== Groups.NEW_GROUP && deck.rename(head.group.name)
            }
        }
    }

    Repeater {
        id: plates
        model: deck.fx.desktops
        Plate { deck: self }
    }

    component Icon: Kirigami.Icon {
        id: icon
        signal clicked
        width: 22
        height: 22
        isMask: true
        color: iconArea.containsMouse ? deck.c.text : deck.c.muted
        MouseArea {
            id: iconArea
            anchors.fill: parent
            anchors.margins: -7
            hoverEnabled: true
            onClicked: icon.clicked()
        }
    }

    Item {
        id: controls
        anchors.fill: parent
        opacity: deck.clamp(deck.fx.open * 1.6 - 0.6, 0, 1)

        Row {
            anchors { right: parent.right; top: parent.top; margins: 24 }
            spacing: 22
            // Neue Arbeitsfläche; unter Plasma gibt es zu Beginn nur eine
            Icon {
                source: "list-add"
                visible: deck.g.count < 20
                onClicked: KWin.Workspace.createDesktop(deck.g.count, "")
            }
            Icon {
                source: deck.settings.showSearch ? "view-visible" : "view-hidden"
                onClicked: deck.settings.showSearch = !deck.settings.showSearch
            }
        }

        // Suche und was gleich passiert
        Rectangle {
            id: say
            readonly property bool wanted: deck.settings.showSearch || deck.query !== ""
            readonly property bool here: deck.lead !== null && deck.fx.running[deck.lead.app.id] !== undefined && deck.fx.windowOn(deck.lead.app.id, deck.aim) !== null
            readonly property string verb: deck.row === "flaechen" ? deck.fx.tr("to") : !deck.lead ? "" : here ? deck.fx.tr("running, jump to")
                : deck.lead.app.single && deck.fx.running[deck.lead.app.id] ? deck.fx.tr("bring to") : deck.fx.tr("open on")
            anchors.horizontalCenter: parent.horizontalCenter
            y: deck.g.sayY - height / 2
            width: line.width + 2
            height: 44
            opacity: wanted ? 1 : 0
            Behavior on opacity { NumberAnimation { duration: 180 } }
            color: deck.c.background
            border.color: deck.c.border
            Row {
                id: line
                x: 1
                height: parent.height
                Item {
                    width: 170
                    height: parent.height
                    clip: true
                    TextInput {
                        id: entry
                        anchors { fill: parent; leftMargin: 14; rightMargin: 10 }
                        verticalAlignment: TextInput.AlignVCenter
                        color: deck.c.text
                        selectionColor: deck.c.accent
                        font.pointSize: 12
                        cursorVisible: false
                        cursorDelegate: Item {}
                        focus: true
                        Keys.onPressed: event => deck.key(event)
                    }
                    Text {
                        anchors { fill: parent; leftMargin: 14 }
                        verticalAlignment: Text.AlignVCenter
                        visible: !entry.text
                        text: deck.fx.tr("Search")
                        color: deck.c.muted
                        font.pointSize: 12
                    }
                }
                Rectangle { width: 1; height: parent.height; color: deck.c.border }
                Row {
                    id: message
                    height: parent.height
                    leftPadding: 16
                    rightPadding: 16
                    spacing: 10
                    Text {
                        anchors.verticalCenter: parent.verticalCenter
                        text: deck.row === "flaechen" ? deck.fx.tr("Switch") : deck.lead ? deck.lead.app.name : deck.query ? deck.fx.tr("No app found") : deck.fx.tr("Empty folder")
                        color: deck.c.text
                        font.pointSize: 13
                        font.bold: true
                    }
                    Text {
                        anchors.verticalCenter: parent.verticalCenter
                        visible: say.verb !== ""
                        text: say.verb
                        color: deck.c.muted
                        font.pointSize: 13
                    }
                    Rectangle {
                        anchors.verticalCenter: parent.verticalCenter
                        visible: say.verb !== ""
                        width: target.implicitWidth + 20
                        height: target.implicitHeight + 2
                        color: deck.c.accent
                        Text {
                            id: target
                            anchors.centerIn: parent
                            text: deck.fx.workspaceName(deck.aim)
                            color: deck.c.background
                            font.pointSize: 13
                            font.bold: true
                        }
                    }
                }
                Rectangle { width: 1; height: parent.height; color: deck.c.border; visible: hint.visible }
                Text {
                    id: hint
                    height: parent.height
                    visible: deck.width > 900
                    leftPadding: 14
                    rightPadding: 14
                    verticalAlignment: Text.AlignVCenter
                    text: deck.news || deck.fx.tr("Change target: 1–{last} or click a workspace", {last: Math.min(9, deck.g.count)})
                    color: deck.c.muted
                    font.pointSize: 10.5
                }
            }
        }

        // Leiste der Gruppen
        Row {
            id: ruler
            x: Math.round(deck.width * 0.14)
            y: deck.height - 92
            spacing: 6
            Repeater {
                model: deck.layout.blocks
                Item {
                    id: item
                    required property var modelData
                    readonly property bool now: modelData.index === deck.group && !deck.query
                    readonly property real sum: deck.layout.blocks.reduce((all, block) => all + block.cols, 0)
                    width: (deck.width - 2 * ruler.x) * modelData.cols / sum - 6
                    height: 40
                    Rectangle {
                        width: parent.width
                        height: 4
                        color: item.now ? deck.c.accent : item.modelData.group.color || (area.containsMouse ? deck.c.muted : deck.c.border)
                    }
                    Text {
                        y: 11
                        width: parent.width
                        horizontalAlignment: Text.AlignHCenter
                        elide: Text.ElideRight
                        text: deck.fx.title(item.modelData.group.name)
                        color: item.now || area.containsMouse ? deck.c.text : deck.c.muted
                        font.pointSize: 10.5
                        font.bold: item.now
                    }
                    MouseArea {
                        id: area
                        anchors.fill: parent
                        hoverEnabled: true
                        acceptedButtons: Qt.LeftButton | Qt.RightButton
                        onClicked: mouse => {
                            if (mouse.button === Qt.RightButton) {
                                deck.groupMenu(item.modelData.group.name);
                                return;
                            }
                            const {index} = item.modelData;
                            entry.text = "";
                            deck.turnTo(index);
                            deck.select(deck.layout.tiles.findIndex(tile => tile.index === index));
                        }
                    }
                }
            }
        }

        // Fußzeile
        component Note: Text {
            anchors.verticalCenter: parent.verticalCenter
            color: deck.c.muted
            font.pointSize: 10.5
        }
        readonly property real edge: deck.width < 2300 ? Math.round(deck.width * 0.035) : ruler.x
        Row {
            x: controls.edge
            y: deck.height - 44
            height: 32
            spacing: 12
            visible: deck.settings.showControls
            Note {
                id: modeNote
                visible: deck.width > 1500
                text: deck.fx.tr("After clicking an app")
            }
            Rectangle {
                anchors.verticalCenter: parent.verticalCenter
                width: mode.implicitWidth + 6
                height: mode.implicitHeight + 6
                color: deck.c.background
                border.color: deck.c.border
                Row {
                    id: mode
                    x: 3
                    y: 3
                    Repeater {
                        model: [["wechseln", "Go to workspace"], ["bleiben", "Stay here"]]
                        Rectangle {
                            id: choice
                            required property var modelData
                            readonly property bool on: deck.settings.afterLaunch === modelData[0]
                            width: choiceText.implicitWidth + 24
                            height: choiceText.implicitHeight + 4
                            color: on ? deck.c.accent : "transparent"
                            Text {
                                id: choiceText
                                anchors.centerIn: parent
                                text: deck.fx.tr(choice.modelData[1])
                                color: choice.on ? deck.c.background : deck.c.muted
                                font.pointSize: 10.5
                                font.bold: choice.on
                            }
                            MouseArea {
                                anchors.fill: parent
                                onClicked: deck.settings.afterLaunch = choice.modelData[0]
                            }
                        }
                    }
                }
            }
        }
        Row {
            anchors.right: parent.right
            anchors.rightMargin: controls.edge
            y: deck.height - 44
            height: 32
            spacing: 12
            Row {
                id: sliders
                height: parent.height
                spacing: 12
                visible: deck.settings.showControls
                Note { text: deck.fx.tr("Side fade") }
                Rail {
                    anchors.verticalCenter: parent.verticalCenter
                    c: deck.c
                    width: deck.width > 1700 ? 190 : 100
                    value: deck.settings.sideFade / 100
                    onMoved: value => (deck.settings.sideFade = Math.round(value * 100))
                }
                Note { text: deck.fx.tr("Curvature") }
                Rail {
                    anchors.verticalCenter: parent.verticalCenter
                    c: deck.c
                    width: deck.width > 1700 ? 190 : 100
                    value: deck.settings.curve / 200
                    onMoved: value => {
                        const next = Math.round(value * 200);
                        deck.settings.curve = Math.abs(next - 50) < 3 ? 50 : next;
                    }
                }
                Note { width: 40; text: `${deck.g.degrees}°` }
            }
            Note { text: deck.fx.tr("Settings") }
            Rectangle {
                anchors.verticalCenter: parent.verticalCenter
                width: 38
                height: 20
                radius: 10
                color: deck.settings.showControls ? deck.c.accent : deck.c.border
                Rectangle {
                    x: deck.settings.showControls ? 21 : 3
                    y: 3
                    width: 14
                    height: 14
                    radius: 7
                    color: deck.c.text
                    Behavior on x { NumberAnimation { duration: 180 } }
                }
                MouseArea {
                    anchors.fill: parent
                    onClicked: deck.settings.showControls = !deck.settings.showControls
                }
            }
        }
    }

    // Mausrad: oben die Flächen, unten die Gruppen. Ein Rad meldet sich oft doppelt oder sehr schnell.
    WheelHandler {
        acceptedDevices: PointerDevice.Mouse | PointerDevice.TouchPad
        orientation: Qt.Vertical
        property real last: 0
        property real rest: 0
        onWheel: event => {
            rest += event.angleDelta.y || -event.angleDelta.x;
            if (Math.abs(rest) < 100)
                return;
            const now = Date.now(), step = (rest > 0 ? -1 : 1) * (deck.settings.reverseScroll ? -1 : 1);
            rest = 0;
            if (now - last < 90)
                return;
            last = now;
            menu.visible = false;
            if (point.position.y < deck.g.sayY)
                deck.pinTo(deck.aim + step);
            else
                deck.stepGroup(step);
        }
    }

    // Name eines Ordners ändern
    Rectangle {
        id: renamer
        property string folderName: ""
        property string problem: ""
        visible: false
        anchors.centerIn: parent
        width: 420
        height: box.implicitHeight + 32
        color: deck.c.background
        border.width: 2
        border.color: deck.c.accent
        MouseArea { anchors.fill: parent; acceptedButtons: Qt.AllButtons }
        Column {
            id: box
            x: 16
            y: 16
            width: parent.width - 32
            spacing: 10
            Text { text: deck.fx.tr("Folder name"); color: deck.c.muted; font.pointSize: 10.5 }
            TextInput {
                id: field
                width: parent.width
                color: deck.c.text
                selectionColor: deck.c.accent
                selectedTextColor: deck.c.background
                font.pointSize: 14
                maximumLength: 40
                clip: true
                onTextEdited: renamer.problem = ""
                Keys.onPressed: event => {
                    if (event.key === Qt.Key_Return || event.key === Qt.Key_Enter || event.key === Qt.Key_Escape) {
                        event.accepted = true;
                        deck.endRename(event.key !== Qt.Key_Escape);
                    }
                }
            }
            Rectangle { width: parent.width; height: 1; color: deck.c.border }
            Text { width: parent.width; wrapMode: Text.Wrap; text: renamer.problem || deck.fx.tr("Enter saves, Esc cancels"); color: renamer.problem ? deck.c.text : deck.c.muted; font.pointSize: 10 }
        }
    }

    MouseArea {
        anchors.fill: parent
        visible: menu.visible
        acceptedButtons: Qt.AllButtons
        onPressed: menu.visible = false
    }
    Menu {
        id: menu
        property point at
        c: deck.c
        visible: false
        x: deck.clamp(at.x, 4, deck.width - width - 4)
        y: deck.clamp(at.y, 4, deck.height - height - 4)
        onDone: visible = false
    }
}
