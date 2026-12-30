// Programmgruppen des Launch Decks. Läuft in der Shell und im Einstellungsfenster, darum nur Gio.
// Gespeichert wird JSON: [{"name": "Werkzeuge", "apps": ["gparted.desktop"], "hidden": false, "color": "#23508c"}, …]
// Die Gruppe mit "favorites": true heißt „Dash“ und zeigt die angehefteten Programme der Shell; "dim": abgeschwächt. Ohne Abgleich merkt sie sich
// eigene Änderungen: "apps" ist ihre Reihenfolge, "extra" kam hier dazu, "removed" wurde hier entfernt.
// Unterordner stehen in "subs": [{"name": "Büro", "apps": […]}]. Ihre Programme bleiben zugleich in "apps" der Gruppe; das erste davon
// bestimmt den Platz des Unterordners. Ein Unterordner hat mindestens zwei Programme, sonst löst er sich auf.
import Gio from 'gi://Gio';
import {_, fill} from './i18n.js';

/** Sammelt neu installierte und aus Ordnern entfernte Programme. Diesen Ordner gibt es immer. */
export const NEW_GROUP = 'Unsortiert';
/** Zeigt die angehefteten Programme der Shell. Bis 0.2.2 hieß dieser Ordner „Favoriten“, load() benennt ihn um. */
export const DASH = 'Dash';
const OLD_DASH = 'Favoriten';
const KNOWN = {
    'Kontakt & Büro': 'dev.vencord.Vesktop com.rtosta.zapzap org.mozilla.thunderbird org.gnome.Contacts org.gnome.Calendar org.gnome.Evolution notion-snap-reborn_notion-snap-reborn io.github.billsecond.mailcraft ai.storyteller.deckcraft org.gnome.TextEditor org.gnome.Evince simple-scan webapp-manager',
    'Medien & Spiele': 'com.spotify.Client org.gnome.eog org.gnome.Snapshot org.gnome.SoundRecorder com.valvesoftware.Steam spacegame-launcher',
    'Entwickeln & Gestalten': 'com.visualstudio.code io.github.shiftey.Desktop com.github.amezin.ddterm ai.storyteller.artcraft-launcher ai.storyteller.cadcraft org.virt_manager.virt-manager virt-manager remote-viewer org.remmina.Remmina',
    'Werkzeuge': 'org.gnome.Calculator org.gnome.clocks quick-select-menu org.gnome.Characters org.gnome.font-viewer org.gnome.FileRoller veracrypt org.gnome.seahorse.Application org.gnome.DejaDup timeshift-gtk org.gnome.DiskUtility gparted org.gnome.baobab org.angryip.ipscan io.github.linx_systems.ClamUI',
    'System': 'org.gnome.Extensions org.freedesktop.Piper polychromatic org.gnome.Tour yelp',
};
const SYSTEM = 'System';
// Die mitgelieferten Ordner sind unter ihrem deutschen Namen gespeichert und werden nur beim Anzeigen übersetzt.
const TITLES = new Map([
    [NEW_GROUP, _('Unsorted')], ['Kontakt & Büro', _('Contact & Office')], ['Medien & Spiele', _('Media & Games')],
    ['Entwickeln & Gestalten', _('Develop & Design')], ['Werkzeuge', _('Tools')], [SYSTEM, _('System')],
]);

/** Anzeigename eines Ordners. */
export const title = name => TITLES.get(name) ?? name;

/** Gespeicherter Name zu einem eingegebenen. */
export const key = text => [...TITLES].find(([, shown]) => shown === text)?.[0] ?? text;
const BY_ID = new Map(Object.entries(KNOWN).flatMap(([name, ids]) => ids.split(' ').map(id => [`${id}.desktop`, name])));
// Reihenfolge zählt: die erste passende Kategorie gewinnt
const BY_CATEGORY = [
    [/\b(Settings|System|PackageManager)\b/, SYSTEM], [/\b(Game|AudioVideo|Audio|Video)\b/, 'Medien & Spiele'],
    [/\b(Development|Graphics)\b/, 'Entwickeln & Gestalten'], [/\b(Office|Email|Chat|InstantMessaging|WebBrowser|Network)\b/, 'Kontakt & Büro'],
];

const isColor = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
const MAX_SAVED = 20;

/** Alle sichtbaren Programme als Map von Kennung zu Gio.AppInfo. */
export const installed = () => new Map(Gio.AppInfo.get_all().filter(app => app.should_show() && app.get_id()).map(app => [app.get_id(), app]));

export const favorites = () => new Gio.Settings({schema_id: 'org.gnome.shell'}).get_strv('favorite-apps');

/** Was im Favoriten-Ordner liegt, in seiner Reihenfolge. */
export function favoriteApps(settings, group) {
    const pinned = favorites();
    if (settings.get_boolean('sync-favorites'))
        return pinned;
    const {apps = [], extra = [], removed = []} = group;
    const known = apps.filter(id => pinned.includes(id) || extra.includes(id));
    return [...known, ...pinned.filter(id => !known.includes(id) && !removed.includes(id))];
}

const strings = value => (Array.isArray(value) ? value : []).filter(id => typeof id === 'string');

/** Gespeicherte Unterordner; jedes Programm liegt höchstens in einem und muss zur Gruppe gehören. */
function readSubs(value, members) {
    const seen = new Set(), names = new Set();
    return (Array.isArray(value) ? value : []).filter(sub => typeof sub?.name === 'string' && sub.name).map(sub => ({
        name: sub.name.slice(0, 40), apps: strings(sub.apps).filter(id => members.includes(id) && !seen.has(id) && seen.add(id)),
    })).filter(({name, apps}) => apps.length > 1 && !names.has(name) && names.add(name));
}

function freeSubName(subs, wanted) {
    let name = wanted;
    for (let i = 2; subs.some(sub => sub.name === name); i++)
        name = `${wanted} ${i}`;
    return name;
}

/**
 * Was in einer Gruppe nebeneinander liegt: {id} für ein Programm, {sub, ids, first} für einen Unterordner.
 * first ist das Programm, das in der Gruppe seinen Platz bestimmt.
 */
export function arrange(ids, subs = []) {
    const done = new Set();
    return ids.flatMap(id => {
        const sub = subs.find(({apps}) => apps.includes(id));
        if (!sub)
            return [{id, first: id}];
        if (done.has(sub))
            return [];
        done.add(sub);
        return [{sub: sub.name, ids: sub.apps.filter(other => ids.includes(other)), first: id}];
    });
}

function suggest(app) {
    const categories = app.get_categories() ?? '';
    return BY_ID.get(app.get_id()) ?? BY_CATEGORY.find(([pattern]) => pattern.test(categories))?.[1] ?? 'Werkzeuge';
}

const byName = apps => (a, b) => apps.get(a).get_name().localeCompare(apps.get(b).get_name());

function defaults(apps) {
    const groups = Object.keys(KNOWN).map(name => ({name, apps: [], hidden: false}));
    for (const [id, app] of apps)
        groups.find(group => group.name === suggest(app)).apps.push(id);
    groups.forEach(group => group.apps.sort(byName(apps)));
    return [{name: DASH, favorites: true, apps: [], hidden: false}, ...groups, {name: NEW_GROUP, apps: [], hidden: false}];
}

/** Gespeicherte Gruppen; eine leere Liste ist gültig, dann liegt alles in „Unsortiert“. Fehlen sie oder sind sie unlesbar, der Vorschlag nach Programmart. */
export function load(settings, apps = installed()) {
    let stored;
    try {
        stored = JSON.parse(settings.get_string('groups') || 'null');
    } catch {
        console.warn('Launch Deck: Die Gruppen sind unlesbar, der Vorschlag wird verwendet.');
    }
    if (!Array.isArray(stored))
        return defaults(apps);
    const seen = new Set();
    const groups = stored.filter(group => typeof group?.name === 'string').map(group => {
        const favorites = group.favorites === true;
        const read = {
            name: group.name.slice(0, 40), favorites, hidden: group.hidden === true, color: isColor(group.color) ? group.color : '',
            // Favoriten liegen zusätzlich in ihrem gewöhnlichen Ordner
            apps: favorites ? strings(group.apps) : strings(group.apps).filter(id => !seen.has(id) && seen.add(id)),
            ...favorites && {extra: strings(group.extra), removed: strings(group.removed), dim: group.dim === true},
        };
        const subs = readSubs(group.subs, favorites ? favoriteApps(settings, read) : read.apps);
        return subs.length ? {...read, subs} : read;
    });
    // Der alte Name wird frei, damit ein gewöhnlicher Ordner so heißen kann
    const old = groups.find(({name, favorites: pinned}) => pinned && name === OLD_DASH);
    if (old)
        old.name = freeName(groups, DASH);
    // Neu installierte Programme sammeln, damit keines verschwindet
    const fresh = [...apps.keys()].filter(id => !seen.has(id)).sort(byName(apps));
    let unsorted = groups.find(({name, favorites: pinned}) => name === NEW_GROUP && !pinned);
    if (!unsorted) {
        unsorted = {name: NEW_GROUP, apps: [], hidden: false};
        groups.push(unsorted);
    }
    unsorted.apps.push(...fresh);
    return groups;
}

export function save(settings, groups) {
    settings.set_string('groups', JSON.stringify(groups.map(({subs = [], ...group}) => {
        const kept = subs.filter(({apps}) => apps.length > 1);
        return kept.length ? {...group, subs: kept} : group;
    })));
}

/** Ein noch freier Name, bei Bedarf mit Nummer. */
export function freeName(groups, wanted) {
    wanted = key(wanted);
    const taken = name => name === NEW_GROUP || groups.some(group => group.name === name);
    let name = wanted;
    for (let i = 2; taken(name); i++)
        name = `${title(wanted)} ${i}`;
    return name;
}

/** Legt einen leeren Ordner vor „Unsortiert“ an und gibt seinen Namen zurück. */
export function add(settings, wanted = _('New folder')) {
    const groups = load(settings);
    const name = freeName(groups, wanted);
    const last = groups.findIndex(group => group.name === NEW_GROUP && !group.favorites);
    groups.splice(last < 0 ? groups.length : last, 0, {name, apps: [], hidden: false, color: ''});
    save(settings, groups);
    return name;
}

/** Löscht einen Ordner; seine Programme landen in „Unsortiert“. Die Favoriten gehören zum Dashboard und bleiben. */
export function remove(settings, name) {
    const groups = load(settings);
    const group = groups.find(other => other.name === name);
    if (!group || group.favorites || name === NEW_GROUP)
        return false;
    const unsorted = groups.find(other => other.name === NEW_GROUP && !other.favorites);
    unsorted.apps.push(...group.apps);
    save(settings, groups.filter(other => other !== group));
    return true;
}

/** Setzt eine Gruppe vor eine andere, ohne before hinter after. Ausgeblendete Gruppen behalten so ihren Platz. */
export function reorder(settings, name, before, after = null) {
    const groups = load(settings);
    const group = groups.find(other => other.name === name);
    const rest = groups.filter(other => other !== group);
    const at = rest.findIndex(other => other.name === (before ?? after));
    if (!group || at < 0)
        return false;
    rest.splice(before === null ? at + 1 : at, 0, group);
    save(settings, rest);
    return true;
}

/** Hintergrundfarbe eines Ordners; leer: keine eigene. */
export function setColor(settings, name, color) {
    const groups = load(settings);
    const group = groups.find(other => other.name === name);
    if (!group)
        return;
    group.color = color;
    save(settings, groups);
}

/** Selbst gemischte Farben, die neueste zuletzt. */
export const savedColors = settings => settings.get_strv('folder-colors').filter(isColor);

export function saveColor(settings, color) {
    settings.set_strv('folder-colors', [...savedColors(settings).filter(other => other !== color), color].slice(-MAX_SAVED));
}

export function forgetColor(settings, color) {
    settings.set_strv('folder-colors', savedColors(settings).filter(other => other !== color));
}

/** Gruppen, in die man Programme legen kann: alle außer den ausgeblendeten. */
export const targets = settings => load(settings).filter(({hidden}) => !hidden);

/** Nimmt Programme aus dem Favoriten-Ordner, ohne das Dashboard zu ändern. Gespeichert wird noch nicht. */
function takeOut(settings, starred, ids) {
    const without = list => list.filter(id => !ids.includes(id));
    Object.assign(starred, {apps: without(favoriteApps(settings, starred)), extra: without(starred.extra ?? []), removed: [...without(starred.removed ?? []), ...ids]});
}

/** Entfernt Programme aus dem Favoriten-Ordner; aus dem Dashboard nur mit Abgleich. Sie liegen weiter in ihrem gewöhnlichen Ordner. */
export function unstar(settings, ids) {
    if (settings.get_boolean('sync-favorites')) {
        pin(settings, ids, false);
        return;
    }
    const groups = load(settings);
    takeOut(settings, groups.find(group => group.favorites), ids);
    save(settings, groups);
}

/**
 * Ändert die Anzeige des Favoriten-Ordners. hidden: ausgeblendet, seine Programme stehen in ihren gewöhnlichen Ordnern.
 * dim: abgeschwächt, wie stark, steht in dash-visibility.
 */
export function showFavorites(settings, state) {
    const groups = load(settings);
    Object.assign(groups.find(group => group.favorites), state);
    save(settings, groups);
}

/**
 * Legt Programme in eine Gruppe. Mit Abgleich heftet das Verschieben zu den Favoriten in der Shell an
 * und das Verschieben von dort löst; ohne Abgleich ändert sich nur der Ordner im Launch Deck.
 * before: Kennung des Programms, vor dem sie landen; ohne Angabe ans Ende.
 * unpin: aus den Favoriten nehmen, wenn sie woanders hinkommen.
 * into: Name des Unterordners, in den sie kommen. onto: Programm, mit dem sie einen neuen Unterordner bilden.
 * subs: Unterordner, die als Ganzes mitgehen, als {group, name}; sonst verlassen die Programme ihren Unterordner.
 * Gibt den Namen des Unterordners zurück, in dem sie liegen, sonst true; false: die Gruppe gibt es nicht.
 */
export function move(settings, ids, name, {before = null, unpin = true, into = null, onto = null, subs = []} = {}) {
    const groups = load(settings);
    const target = groups.find(group => group.name === name);
    if (!target || (into !== null && !target.subs?.some(sub => sub.name === into)))
        return false;
    const shell = new Gio.Settings({schema_id: 'org.gnome.shell'});
    const synced = settings.get_boolean('sync-favorites');
    const without = (list, gone = ids) => list.filter(id => !gone.includes(id));
    const units = subs.map(wanted => groups.find(group => group.name === wanted.group)?.subs?.find(sub => sub.name === wanted.name)).filter(Boolean).map(sub => ({...sub}));
    // Ein Unterordner nimmt auch Programme mit, die gerade nicht zu sehen sind, etwa weil sie im Dash stehen
    const all = target.favorites ? ids : [...new Set([...ids, ...units.flatMap(({apps}) => apps)])];
    target.subs ??= [];
    if (onto !== null) {
        into = freeSubName(target.subs, _('New folder'));
        target.subs.push({name: into, apps: [onto]});
    }
    const leave = group => {
        group.subs = group.subs?.map(sub => ({...sub, apps: without(sub.apps, all)})).filter(sub => sub.apps.length || (group === target && sub.name === into));
    };
    const insert = list => {
        const rest = without(list, all);
        // Im Unterordner hinter dessen Programme, damit er an seinem Platz bleibt
        const members = into === null ? [] : target.subs.find(sub => sub.name === into).apps;
        const last = rest.findLastIndex(id => members.includes(id));
        // Zieht das Programm an der Einfügestelle selbst mit um, zählt das nächste, das bleibt
        const anchor = all.includes(before) ? list.slice(list.indexOf(before)).find(id => !all.includes(id)) : before;
        const at = last < 0 ? rest.indexOf(anchor) : last + 1;
        rest.splice(at < 0 ? rest.length : at, 0, ...all);
        return rest;
    };
    const fillSubs = () => {
        for (const sub of target.subs.filter(other => other.name === into)) {
            const at = sub.apps.indexOf(before);
            sub.apps.splice(at < 0 ? sub.apps.length : at, 0, ...all);
        }
        for (const unit of units)
            target.subs.push({name: freeSubName(target.subs, unit.name), apps: unit.apps.filter(id => all.includes(id))});
    };
    if (target.favorites) {
        leave(target);
        const next = insert(favoriteApps(settings, target));
        fillSubs();
        if (synced) {
            shell.set_strv('favorite-apps', next);
        } else {
            const pinned = favorites();
            Object.assign(target, {apps: next, extra: next.filter(id => !pinned.includes(id)), removed: without(target.removed ?? [])});
        }
        save(settings, groups);
        return into ?? true;
    }
    for (const group of groups) {
        if (group.favorites)
            continue;
        leave(group);
        if (group !== target)
            group.apps = without(group.apps, all);
    }
    target.apps = insert(target.apps);
    fillSubs();
    // Nur herausnehmen, wenn es die Favoriten hier gibt, sonst liegt das Programm ohnehin schon in seiner Gruppe
    const from = unpin && groups.find(group => group.favorites && !group.hidden);
    const leaving = from ? favoriteApps(settings, from).filter(id => ids.includes(id)) : [];
    if (leaving.length && !synced)
        takeOut(settings, from, leaving);
    save(settings, groups);
    if (leaving.length && synced)
        shell.set_strv('favorite-apps', without(favorites()));
    return into ?? true;
}

/** Löst einen Unterordner auf; seine Programme liegen danach an seinem Platz in der Gruppe. */
export function dissolve(settings, groupName, name) {
    const groups = load(settings);
    const group = groups.find(other => other.name === groupName);
    const sub = group?.subs?.find(other => other.name === name);
    if (!sub)
        return false;
    group.subs = group.subs.filter(other => other !== sub);
    if (!group.favorites) {
        const at = group.apps.findIndex(id => sub.apps.includes(id));
        group.apps = group.apps.filter(id => !sub.apps.includes(id));
        group.apps.splice(at, 0, ...sub.apps);
    }
    save(settings, groups);
    return true;
}

/** Benennt einen Unterordner um und gibt sonst den Hinderungsgrund zurück. */
export function renameSub(settings, groupName, name, wanted) {
    if (!wanted)
        return _('The folder needs a name.');
    const groups = load(settings);
    const group = groups.find(other => other.name === groupName);
    const sub = group?.subs?.find(other => other.name === name);
    if (!sub)
        return _('This folder no longer exists.');
    if (wanted !== name && group.subs.some(other => other.name === wanted))
        return fill(_('“{name}” already exists.'), {name: wanted});
    sub.name = wanted;
    save(settings, groups);
    return '';
}

/** Ein selbst angelegter Ordner: weder mitgeliefert noch „Unsortiert“ oder die Favoriten. */
export const isOwn = ({name, favorites: pinned}) => !pinned && name !== NEW_GROUP && !Object.hasOwn(KNOWN, name);

/** Wohin Programme nach ihrer Art gehören, als Map von Ordnername zu Kennungen. Fehlt der Ordner oder ist er ausgeblendet: „Unsortiert“. */
export function homes(settings, ids) {
    const apps = installed();
    const names = targets(settings).filter(({favorites: pinned}) => !pinned).map(({name}) => name);
    const found = new Map();
    for (const id of ids) {
        const wanted = apps.has(id) ? suggest(apps.get(id)) : NEW_GROUP;
        const name = names.includes(wanted) ? wanted : NEW_GROUP;
        found.set(name, [...found.get(name) ?? [], id]);
    }
    return found;
}

/** Heftet Programme im Dashboard der Shell an oder löst sie dort. Ihr gewöhnlicher Ordner bleibt gemerkt. */
export function pin(settings, ids, on) {
    const shell = new Gio.Settings({schema_id: 'org.gnome.shell'});
    const pinned = favorites();
    if (on) {
        // Neu angeheftet heißt auch: wieder im Favoriten-Ordner zeigen, selbst wenn es dort einmal entfernt wurde
        const groups = load(settings);
        const starred = groups.find(group => group.favorites);
        if (starred?.removed?.some(id => ids.includes(id))) {
            starred.removed = starred.removed.filter(id => !ids.includes(id));
            save(settings, groups);
        }
        shell.set_strv('favorite-apps', [...pinned, ...ids.filter(id => !pinned.includes(id))]);
    } else {
        shell.set_strv('favorite-apps', pinned.filter(id => !ids.includes(id)));
    }
}

/** Warum eine Gruppe nicht so heißen darf; leer: sie darf. */
export function nameProblem(groups, group, name) {
    if (!name)
        return _('The group needs a name.');
    if (group.name === NEW_GROUP && !group.favorites && name !== NEW_GROUP)
        return fill(_('“{name}” is fixed and keeps its name.'), {name: title(NEW_GROUP)});
    const taken = name !== group.name && (name === NEW_GROUP || groups.some(other => other.name === name));
    return taken ? fill(_('“{name}” already exists.'), {name: title(name)}) : '';
}

/**
 * Nur was angezeigt wird: ohne ausgeblendete Gruppen; Favoriten stehen nicht doppelt da.
 * Ein leerer Ordner bleibt sichtbar, damit man ihn füllen kann, „Unsortiert“ und die Favoriten nicht.
 */
export function visible(settings) {
    const apps = installed();
    const groups = load(settings, apps).filter(group => !group.hidden);
    const starred = groups.find(group => group.favorites);
    const pinned = starred ? favoriteApps(settings, starred).filter(id => apps.has(id)) : [];
    return groups.map(group => {
        const own = group.apps.filter(id => apps.has(id));
        const shown = group.favorites ? pinned : own.filter(id => !pinned.includes(id));
        return {name: group.name, color: group.color ?? '', dim: group.dim === true, items: arrange(shown, group.subs), empty: !own.length && !group.favorites && group.name !== NEW_GROUP};
    }).filter(group => group.items.length || group.empty);
}
