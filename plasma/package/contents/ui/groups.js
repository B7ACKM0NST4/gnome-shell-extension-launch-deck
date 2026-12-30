// Programmgruppen, übertragen aus src/lib/groups.js und mit demselben Speicherformat. Unterordner gibt es hier noch nicht.
// apps: Verzeichnis von Kennung zu Programm; pinned: Kennungen der an der Fensterleiste angehefteten Programme.
.pragma library

const NEW_GROUP = "Unsortiert";
const DASH = "Dash";
const KNOWN = {
    "Kontakt & Büro": "dev.vencord.Vesktop com.rtosta.zapzap org.mozilla.thunderbird org.kde.kontact org.kde.kaddressbook org.kde.korganizer org.kde.kwrite org.kde.okular org.kde.skanpage",
    "Medien & Spiele": "com.spotify.Client com.valvesoftware.Steam steam org.kde.gwenview org.kde.elisa org.kde.kamoso org.kde.haruna org.kde.dragonplayer",
    "Entwickeln & Gestalten": "com.visualstudio.code code org.kde.kate org.kde.krita org.kde.kdevelop virt-manager org.remmina.Remmina",
    "Werkzeuge": "org.kde.kcalc org.kde.kclock org.kde.ark org.kde.spectacle org.kde.kcharselect org.kde.filelight org.kde.kfind org.kde.kwalletmanager org.kde.plasma.emojier veracrypt gparted org.kde.partitionmanager",
    "System": "org.kde.dolphin org.kde.konsole org.kde.discover systemsettings org.kde.kinfocenter org.kde.plasma-systemmonitor org.kde.khelpcenter",
};
const BY_CATEGORY = [
    [/^(Settings|System|PackageManager)$/, "System"], [/^(Game|AudioVideo|Audio|Video)$/, "Medien & Spiele"],
    [/^(Development|Graphics)$/, "Entwickeln & Gestalten"], [/^(Office|Email|Chat|InstantMessaging|WebBrowser|Network)$/, "Kontakt & Büro"],
];
const FOLDER_COLORS = ["#7f2d33", "#8a4b1f", "#7a6418", "#2f6b3f", "#1f6b6b", "#23508c", "#5a3d8f", "#8a3566", "#5c4433", "#4a5561"];

const strings = value => (Array.isArray(value) ? value : []).filter(id => typeof id === "string");
const isColor = value => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
const byName = apps => (a, b) => apps[a].name.localeCompare(apps[b].name);

function suggest(app) {
    const id = app.id.replace(/\.desktop$/, "");
    const known = Object.keys(KNOWN).find(name => KNOWN[name].split(" ").includes(id));
    const match = BY_CATEGORY.find(([pattern]) => app.categories.some(category => pattern.test(category)));
    return known ?? (match ? match[1] : "Werkzeuge");
}

function defaults(apps) {
    const groups = Object.keys(KNOWN).map(name => ({name, favorites: false, apps: [], hidden: false, color: ""}));
    for (const id of Object.keys(apps))
        groups.find(group => group.name === suggest(apps[id])).apps.push(id);
    groups.forEach(group => group.apps.sort(byName(apps)));
    return [{name: DASH, favorites: true, apps: [], extra: [], removed: [], dim: false, hidden: false, color: ""},
        ...groups, {name: NEW_GROUP, favorites: false, apps: [], hidden: false, color: ""}];
}

/** Gespeicherte Gruppen; fehlen sie oder sind sie unlesbar, der Vorschlag nach Programmart. */
function load(raw, apps) {
    let stored = null;
    try {
        stored = JSON.parse(raw || "null");
    } catch (error) {
        console.warn("Launch Deck: Die Gruppen sind unlesbar, der Vorschlag wird verwendet.");
    }
    if (!Array.isArray(stored))
        return defaults(apps);
    const seen = new Set();
    const groups = stored.filter(group => group && typeof group.name === "string").map(group => {
        const favorites = group.favorites === true;
        const read = {name: group.name.slice(0, 40), favorites, hidden: group.hidden === true, color: isColor(group.color) ? group.color : ""};
        read.apps = favorites ? strings(group.apps) : strings(group.apps).filter(id => !seen.has(id) && seen.add(id));
        if (favorites)
            Object.assign(read, {extra: strings(group.extra), removed: strings(group.removed), dim: group.dim === true});
        return read;
    });
    let unsorted = groups.find(group => group.name === NEW_GROUP && !group.favorites);
    if (!unsorted) {
        unsorted = {name: NEW_GROUP, favorites: false, apps: [], hidden: false, color: ""};
        groups.push(unsorted);
    }
    // Neu installierte Programme sammeln, damit keines verschwindet
    unsorted.apps.push(...Object.keys(apps).filter(id => !seen.has(id)).sort(byName(apps)));
    return groups;
}

/** Was im Ordner „Dash“ liegt: die angehefteten Programme und eigene Änderungen daran. */
function favoriteApps(group, pinned) {
    const known = group.apps.filter(id => pinned.includes(id) || group.extra.includes(id));
    return [...known, ...pinned.filter(id => !known.includes(id) && !group.removed.includes(id))];
}

/** Nur was angezeigt wird; Programme im Dash stehen nicht doppelt da. */
function visible(groups, apps, pinned) {
    const open = groups.filter(group => !group.hidden);
    const starred = open.find(group => group.favorites);
    const dash = starred ? favoriteApps(starred, pinned).filter(id => apps[id]) : [];
    return open.map(group => {
        const own = group.apps.filter(id => apps[id]);
        const ids = group.favorites ? dash : own.filter(id => !dash.includes(id));
        return {name: group.name, color: group.color, dim: group.dim === true, favorites: group.favorites, ids,
            empty: !own.length && !group.favorites && group.name !== NEW_GROUP};
    }).filter(group => group.ids.length || group.empty);
}

/** Legt ein Programm in eine Gruppe; im Dash bleibt es dabei auch in seinem gewöhnlichen Ordner. */
function move(groups, id, name, pinned) {
    const target = groups.find(group => group.name === name);
    const starred = groups.find(group => group.favorites);
    if (!target)
        return groups;
    if (target.favorites) {
        const next = [...favoriteApps(target, pinned).filter(other => other !== id), id];
        Object.assign(target, {apps: next, extra: next.filter(other => !pinned.includes(other)), removed: target.removed.filter(other => other !== id)});
        return groups;
    }
    for (const group of groups.filter(other => !other.favorites))
        group.apps = group.apps.filter(other => other !== id);
    target.apps.push(id);
    if (starred && !starred.hidden && favoriteApps(starred, pinned).includes(id))
        unstar(groups, id, pinned);
    return groups;
}

/** Nimmt ein Programm nur aus dem Ordner „Dash“, an der Fensterleiste bleibt es angeheftet. */
function unstar(groups, id, pinned) {
    const starred = groups.find(group => group.favorites);
    const without = list => list.filter(other => other !== id);
    Object.assign(starred, {apps: without(favoriteApps(starred, pinned)), extra: without(starred.extra), removed: [...without(starred.removed), id]});
    return groups;
}

function freeName(groups, wanted) {
    let name = wanted;
    for (let i = 2; groups.some(group => group.name === name); i++)
        name = `${wanted} ${i}`;
    return name;
}

/** Legt einen Ordner vor „Unsortiert“ an und gibt seinen Namen zurück. */
function add(groups, wanted) {
    const name = freeName(groups, wanted);
    const last = groups.findIndex(group => group.name === NEW_GROUP && !group.favorites);
    groups.splice(last, 0, {name, favorites: false, apps: [], hidden: false, color: ""});
    return name;
}

/** Löscht einen Ordner; seine Programme kommen in „Unsortiert“. */
function remove(groups, name) {
    const group = groups.find(other => other.name === name);
    if (!group || group.favorites || name === NEW_GROUP)
        return groups;
    groups.find(other => other.name === NEW_GROUP && !other.favorites).apps.push(...group.apps);
    return groups.filter(other => other !== group);
}
