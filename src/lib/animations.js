// Alle Animationen: die mitgelieferten und die eigenen aus dem Ordner des Benutzers.
// Läuft in der Shell und im Einstellungsfenster, darum nur Gio und GLib.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import flug from './animations/flug.js';
import hochklappen from './animations/hochklappen.js';
import wuerfeln from './animations/wuerfeln.js';
import {_, fill} from './i18n.js';

/** Zeitpunkte, für die es Animationen gibt: Schlüssel der Auswahl je Zeitpunkt. */
export const KEYS = {oeffnen: 'open-animation', starten: 'start-animation'};
export const NONE = 'keine';
const BUILT_IN = new Map(Object.entries({wuerfeln, hochklappen, flug}));
export const FOLDER = GLib.build_filenamev([GLib.get_user_data_dir(), 'launch-deck', 'animations']);

/** Was an einer Animation nicht stimmt; leer: sie ist in Ordnung. */
function problem(animation) {
    if (typeof animation?.name !== 'string' || !animation.name.trim())
        return _('The name (name) is missing.');
    if (!Object.hasOwn(KEYS, animation.when))
        return _('when must be “oeffnen” or “starten”.');
    if (typeof animation.frame !== 'function')
        return _('The function frame is missing.');
    if (!Array.isArray(animation.options) || !animation.options.some(option => option?.key === 'dauer'))
        return _('“dauer” is missing in options.');
    const broken = animation.options.find(option => typeof option?.key !== 'string' || typeof option.name !== 'string' || ![option.min, option.max, option.value].every(Number.isFinite) || option.min >= option.max);
    return broken ? fill(_('The option “{name}” needs key, name, min, max and value.'), {name: broken?.key ?? '?'}) : '';
}

export class Animations {
    constructor(settings) {
        this.settings = settings;
        this.all = new Map(BUILT_IN);
        this.broken = []; // [Dateiname, Grund]
    }

    /** Liest die eigenen Dateien neu ein; geänderte gelten sofort. */
    async load() {
        const all = new Map(BUILT_IN), broken = [];
        for (const [file, version] of this._files()) {
            let reason, animation;
            try {
                animation = (await import(this._copy(file, version))).default;
                reason = problem(animation);
            } catch (error) {
                reason = error.lineNumber ? fill(_('{message} (line {line})'), {message: error.message, line: error.lineNumber}) : error.message;
            }
            if (reason)
                broken.push([file, reason]);
            else
                all.set(`eigene/${file}`, animation);
        }
        this.all = all;
        this.broken = broken;
    }

    _files() {
        const folder = Gio.File.new_for_path(FOLDER);
        const files = [];
        try {
            const list = folder.enumerate_children('standard::name,time::modified,time::modified-usec', Gio.FileQueryInfoFlags.NONE, null);
            for (let info = list.next_file(null); info; info = list.next_file(null)) {
                const name = info.get_name();
                if (name.endsWith('.js'))
                    files.push([name, `${info.get_attribute_uint64('time::modified')}-${info.get_attribute_uint32('time::modified-usec')}`]);
            }
        } catch {
            return []; // ohne Ordner gibt es keine eigenen
        }
        return files.sort(([a], [b]) => a.localeCompare(b));
    }

    /** GJS lädt jede Adresse nur einmal. Eine Kopie mit der Änderungszeit im Pfad lädt die geänderte Datei trotzdem neu. */
    _copy(file, version) {
        const folder = GLib.build_filenamev([GLib.get_user_cache_dir(), 'launch-deck', 'animations', version]);
        const copy = Gio.File.new_for_path(folder).get_child(file);
        if (!copy.query_exists(null)) {
            GLib.mkdir_with_parents(folder, 0o755);
            Gio.File.new_for_path(FOLDER).get_child(file).copy(copy, Gio.FileCopyFlags.OVERWRITE, null, null);
        }
        return copy.get_uri();
    }

    /** Alle Animationen für diesen Zeitpunkt als [Kennung, Animation]. */
    list(when) {
        return [...this.all].filter(([, animation]) => animation.when === when);
    }

    /** Die gewählte Animation als {id, animation, options}, null: keine. */
    chosen(when) {
        const id = this.settings.get_string(KEYS[when]);
        const animation = this.all.get(id);
        return animation?.when === when ? {id, animation, options: this.options(id)} : null;
    }

    /** Eingestellte Werte, sonst die vorgegebenen. */
    options(id) {
        const stored = this._stored()[id] ?? {};
        return Object.fromEntries(this.all.get(id).options.map(({key, min, max, value}) => [key, Math.max(min, Math.min(max, Number.isFinite(stored[key]) ? stored[key] : value))]));
    }

    setOption(id, key, value) {
        const stored = this._stored();
        stored[id] = {...stored[id], [key]: value};
        this.settings.set_string('animation-options', JSON.stringify(stored));
    }

    _stored() {
        try {
            const stored = JSON.parse(this.settings.get_string('animation-options'));
            return stored && typeof stored === 'object' ? stored : {};
        } catch {
            return {};
        }
    }

    /** Legt eine Kopie der Vorlage in den eigenen Ordner und gibt ihren Pfad zurück. */
    addTemplate() {
        GLib.mkdir_with_parents(FOLDER, 0o755);
        const german = GLib.get_language_names()[0].startsWith('de');
        const base = german ? 'meine-animation' : 'my-animation';
        const source = Gio.File.new_for_uri(import.meta.url).get_parent().resolve_relative_path(german ? 'animations/vorlage.js' : 'animations/template.js');
        const folder = Gio.File.new_for_path(FOLDER);
        let target = folder.get_child(`${base}.js`);
        for (let i = 2; target.query_exists(null); i++)
            target = folder.get_child(`${base}-${i}.js`);
        source.copy(target, Gio.FileCopyFlags.TARGET_DEFAULT_PERMS, null, null);
        return target.get_path();
    }
}
