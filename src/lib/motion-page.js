// Einstellungsseite für die Animationen. Jede hat ihren eigenen Tab mit allen ihren Reglern.
import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';
import {Animations, FOLDER, KEYS, NONE} from './animations.js';
import {addTabs, button} from './profile-list.js';

const TITLES = {
    oeffnen: ['Beim Öffnen', 'So erscheinen die Programme.'],
    starten: ['Beim Starten eines Programms', 'Zu sehen, wenn das Launch Deck offen bleibt oder auf die Animation wartet.'],
};
const GENERAL = 'Allgemein';

export class MotionPage {
    /** tempo: Zeile für das allgemeine Tempo. slider: baut einen Regler {title, subtitle, min, max, step, marks, value, changed}. */
    constructor(window, settings, {tempo, slider}) {
        Object.assign(this, {window, settings, slider});
        this.animations = new Animations(settings);
        this.page = new Adw.PreferencesPage({title: 'Animation', icon_name: 'media-playback-start-symbolic'});
        this.general = new Adw.PreferencesGroup({title: 'Tempo'});
        this.general.add(tempo);
        this.open = GENERAL;
        this.groups = [];
        this.syncs = []; // gleichen Auswahl und Schalter ab
        for (const key of Object.values(KEYS))
            settings.connect(`changed::${key}`, () => this.syncs.forEach(sync => sync()));
        this._show();
        this._reload();
    }

    async _reload() {
        await this.animations.load();
        this._show();
    }

    _show() {
        this.groups.forEach(group => this.page.remove(group));
        this.syncs = [];
        const whens = Object.keys(KEYS);
        const tabs = [
            [GENERAL, [this.general, ...whens.map(when => this._choice(when))]],
            ...whens.flatMap(when => this.animations.list(when)).map(([id, animation]) => [animation.short ?? animation.name, [this._animation(id, animation)]]),
            ['Eigene', [this._own()]],
        ];
        if (!tabs.some(([title]) => title === this.open))
            this.open = GENERAL;
        this.groups = addTabs(this.page, tabs, {open: this.open, opened: title => (this.open = title), homogeneous: false});
    }

    /** Auswahl der Animation für einen Zeitpunkt. */
    _choice(when) {
        const [title, description] = TITLES[when];
        const group = new Adw.PreferencesGroup({title, description});
        let first = null;
        for (const [id, name] of [...this.animations.list(when).map(([key, animation]) => [key, animation.name]), [NONE, 'Keine Animation']]) {
            const radio = new Gtk.CheckButton({group: first, valign: Gtk.Align.CENTER});
            first ??= radio;
            this._sync(() => (radio.active = this._chosen(when) === id));
            radio.connect('toggled', () => radio.active && this._choose(when, id));
            const row = new Adw.ActionRow({title: name, use_markup: false, activatable_widget: radio});
            row.add_prefix(radio);
            group.add(row);
        }
        if (when === 'starten') {
            const wait = new Adw.SwitchRow({title: 'Vor dem Wechseln auf die Animation warten', subtitle: 'Aus: „Zur Fläche wechseln“ wechselt sofort, ohne Animation.'});
            this.settings.bind('launch-wait', wait, 'active', Gio.SettingsBindFlags.DEFAULT);
            group.add(wait);
        }
        return group;
    }

    /** Alles, was zu einer Animation gehört. */
    _animation(id, {name, description = '', when, options}) {
        const group = new Adw.PreferencesGroup({title: GLib.markup_escape_text(name, -1), description: GLib.markup_escape_text(description, -1)});
        const use = new Adw.SwitchRow({title: 'Diese Animation verwenden', subtitle: TITLES[when][0]});
        this._sync(() => (use.active = this._chosen(when) === id));
        use.connect('notify::active', () => {
            if (use.active !== (this._chosen(when) === id))
                this._choose(when, use.active ? id : NONE);
        });
        group.add(use);
        const values = this.animations.options(id);
        for (const {key, name: title, note = '', min, max, step = 1, marks = [], value: standard} of options) {
            group.add(this.slider({
                title, subtitle: note, min, max, step, value: values[key], changed: value => this.animations.setOption(id, key, value),
                marks: [...marks.filter(([place]) => place !== standard), [standard, 'Standard']],
            }));
        }
        return group;
    }

    _chosen(when) {
        return this.animations.chosen(when)?.id ?? NONE;
    }

    _choose(when, id) {
        if (this._chosen(when) !== id)
            this.settings.set_string(KEYS[when], id);
    }

    _sync(sync) {
        this.syncs.push(sync);
        sync();
    }

    _own() {
        const group = new Adw.PreferencesGroup({title: 'Eigene Animationen', description: 'Jede ist eine Datei in deinem Animationsordner und bekommt oben einen eigenen Tab. Dateien von anderen vorher ansehen: Sie laufen mit deinen Rechten.'});
        const add = new Adw.ActionRow({title: 'Neue Animation', subtitle: 'Legt eine erklärte Vorlage an und öffnet sie'});
        add.add_suffix(button('Anlegen', () => this._attempt(() => {
            const path = this.animations.addTemplate();
            this._reload();
            this._open(path);
        }), 'suggested-action'));
        group.add(add);
        const folder = new Adw.ActionRow({title: 'Animationsordner', subtitle: 'Hier legst du auch Animationen von anderen ab'});
        folder.add_suffix(button('Neu einlesen', () => this._reload()));
        folder.add_suffix(button('Öffnen', () => this._attempt(() => {
            Gio.File.new_for_path(FOLDER).query_exists(null) || Gio.File.new_for_path(FOLDER).make_directory_with_parents(null);
            this._open(FOLDER);
        })));
        group.add(folder);
        for (const [file, reason] of this.animations.broken)
            group.add(new Adw.ActionRow({title: `${file} funktioniert nicht`, subtitle: reason, use_markup: false, icon_name: 'dialog-warning-symbolic'}));
        return group;
    }

    _open(path) {
        new Gtk.FileLauncher({file: Gio.File.new_for_path(path)}).launch(this.window, null, null);
    }

    _attempt(action) {
        try {
            action();
        } catch (error) {
            this.window.add_toast(new Adw.Toast({title: error.message, use_markup: false}));
        }
    }
}
