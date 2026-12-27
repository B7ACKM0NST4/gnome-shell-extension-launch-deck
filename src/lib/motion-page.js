// Einstellungsseite für die Animationen. Jede hat ihren eigenen Tab mit allen ihren Reglern.
import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';
import {Animations, FOLDER, KEYS, NONE} from './animations.js';
import {_, fill} from './i18n.js';
import {addTabs, button} from './profile-list.js';

const TITLES = {
    oeffnen: [_('When opening'), _('This is how the apps appear.')],
    starten: [_('When launching an app'), _('Visible when Launch Deck stays open or waits for the animation.')],
};
const GENERAL = _('General');

export class MotionPage {
    /** tempo: Zeile für das allgemeine Tempo. slider: baut einen Regler {title, subtitle, min, max, step, marks, value, changed}. */
    constructor(window, settings, {tempo, slider}) {
        Object.assign(this, {window, settings, slider});
        this.animations = new Animations(settings);
        this.page = new Adw.PreferencesPage({title: _('Animation'), icon_name: 'media-playback-start-symbolic'});
        this.general = new Adw.PreferencesGroup({title: _('Speed')});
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
            [_('Custom'), [this._own()]],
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
        for (const [id, name] of [...this.animations.list(when).map(([key, animation]) => [key, animation.name]), [NONE, _('No animation')]]) {
            const radio = new Gtk.CheckButton({group: first, valign: Gtk.Align.CENTER});
            first ??= radio;
            this._sync(() => (radio.active = this._chosen(when) === id));
            radio.connect('toggled', () => radio.active && this._choose(when, id));
            const row = new Adw.ActionRow({title: name, use_markup: false, activatable_widget: radio});
            row.add_prefix(radio);
            group.add(row);
        }
        if (when === 'starten') {
            const wait = new Adw.SwitchRow({title: _('Wait for the animation before switching'), subtitle: _('Off: “Go to workspace” switches immediately, without animation.')});
            this.settings.bind('launch-wait', wait, 'active', Gio.SettingsBindFlags.DEFAULT);
            group.add(wait);
        }
        return group;
    }

    /** Alles, was zu einer Animation gehört. */
    _animation(id, {name, description = '', when, options}) {
        const group = new Adw.PreferencesGroup({title: GLib.markup_escape_text(name, -1), description: GLib.markup_escape_text(description, -1)});
        const use = new Adw.SwitchRow({title: _('Use this animation'), subtitle: TITLES[when][0]});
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
                marks: [...marks.filter(([place]) => place !== standard), [standard, _('Default')]],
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
        const group = new Adw.PreferencesGroup({title: _('Custom animations'), description: _('Each one is a file in your animations folder and gets its own tab above. Check files from other people first: they run with your permissions.')});
        const add = new Adw.ActionRow({title: _('New animation'), subtitle: _('Creates a commented template and opens it')});
        add.add_suffix(button(_('Create'), () => this._attempt(() => {
            const path = this.animations.addTemplate();
            this._reload();
            this._open(path);
        }), 'suggested-action'));
        group.add(add);
        const folder = new Adw.ActionRow({title: _('Animations folder'), subtitle: _('Animations from other people go here too')});
        folder.add_suffix(button(_('Reload'), () => this._reload()));
        folder.add_suffix(button(_('Open'), () => this._attempt(() => {
            Gio.File.new_for_path(FOLDER).query_exists(null) || Gio.File.new_for_path(FOLDER).make_directory_with_parents(null);
            this._open(FOLDER);
        })));
        group.add(folder);
        for (const [file, reason] of this.animations.broken)
            group.add(new Adw.ActionRow({title: fill(_('{file} does not work'), {file}), subtitle: reason, use_markup: false, icon_name: 'dialog-warning-symbolic'}));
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
