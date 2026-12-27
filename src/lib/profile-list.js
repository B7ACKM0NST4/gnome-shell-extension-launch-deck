// Bausteine für das Einstellungsfenster: Tabs innerhalb einer Seite und die Liste zum Speichern und Laden von Profilen.
import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gtk from 'gi://Gtk';
import {_, fill} from './i18n.js';
import {STANDARD, profileTitle} from './profiles.js';

export function button(label, action, style) {
    const widget = new Gtk.Button({label, valign: Gtk.Align.CENTER});
    if (style)
        widget.add_css_class(style);
    widget.connect('clicked', action);
    return widget;
}

/** Schmalere Knöpfe, damit mehrere Tabs nebeneinander passen. */
function narrow(bar) {
    const style = new Gtk.CssProvider();
    style.load_from_string('.launch-deck-tabs > button { padding-left: 11px; padding-right: 11px; }');
    Gtk.StyleContext.add_provider_for_display(Gdk.Display.get_default(), style, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);
    bar.add_css_class('launch-deck-tabs');
}

/**
 * Legt eine Leiste mit Tabs an, tabs: [[Titel, [Gruppen der Seite]], …].
 * open: Titel des offenen Tabs, sonst der erste. opened(Titel) meldet einen Wechsel.
 * Gibt alles zurück, was der Seite hinzugefügt wurde.
 */
export function addTabs(page, tabs, {open = tabs[0][0], opened = () => {}, homogeneous = true} = {}) {
    const bar = new Gtk.Box({css_classes: ['linked'], halign: Gtk.Align.CENTER, homogeneous});
    if (!homogeneous)
        narrow(bar);
    let first = null;
    for (const [label, groups] of tabs) {
        const tab = new Gtk.ToggleButton({label, active: label === open, group: first});
        groups.forEach(group => (group.visible = tab.active));
        tab.connect('toggled', () => {
            groups.forEach(group => (group.visible = tab.active));
            if (tab.active)
                opened(label);
        });
        first ??= tab;
        bar.append(tab);
    }
    const holder = new Adw.PreferencesGroup();
    // Viele Tabs lassen sich seitlich schieben, statt das Fenster breiter zu machen
    holder.add(new Gtk.ScrolledWindow({child: bar, vscrollbar_policy: Gtk.PolicyType.NEVER, propagate_natural_height: true}));
    const added = [holder, ...tabs.flatMap(([, groups]) => groups)];
    added.forEach(group => page.add(group));
    return added;
}

export class ProfileList {
    /** profiles: groupProfiles oder colorProfiles. loaded: wird nach jedem Laden aufgerufen. */
    constructor(window, settings, profiles, {title, description, loaded}) {
        Object.assign(this, {window, settings, profiles, loaded});
        this.group = new Adw.PreferencesGroup({title, description});
        this.group.set_header_suffix(button(_('Save as …'), () => this._saveAs(), 'suggested-action'));
        this.rows = [];
        this.show();
    }

    show() {
        const {settings, profiles} = this;
        const active = profiles.active(settings), changed = profiles.changed(settings);
        this.rows.forEach(row => this.group.remove(row));
        this.rows = profiles.names(settings).map(name => {
            const own = !profiles.isTemplate(name), here = name === active;
            const state = here ? changed ? _('Loaded, then changed and not saved yet') : _('Loaded') : '';
            const row = new Adw.ActionRow({title: profileTitle(name), use_markup: false, subtitle: [own ? '' : _('Template'), state].filter(Boolean).join(' · ')});
            if (!here || changed)
                row.add_suffix(button(here ? _('Discard changes') : _('Load'), () => this._askLoad(name)));
            if (own)
                row.add_suffix(button(_('Delete'), () => this._askRemove(name), 'destructive-action'));
            this.group.add(row);
            return row;
        });
    }

    load(name) {
        this.profiles.load(this.settings, name);
        this.show();
        this.loaded();
    }

    _askLoad(name) {
        if (this.profiles.changed(this.settings))
            this._confirm(fill(_('Load “{name}”?'), {name: profileTitle(name)}), _('Your changes are not saved in any profile yet and will be lost.'), _('Load'), () => this.load(name));
        else
            this.load(name);
    }

    _askRemove(name) {
        const here = name === this.profiles.active(this.settings);
        this._confirm(fill(_('Delete profile “{name}”?'), {name}), here ? _('“Default” will be loaded afterwards.') : _('The current state stays unchanged.'), _('Delete'), () => this.remove(name));
    }

    remove(name) {
        const here = name === this.profiles.active(this.settings);
        this.profiles.remove(this.settings, name);
        if (here)
            this.load(STANDARD);
        else
            this.show();
    }

    save(name) {
        this.profiles.create(this.settings, name);
        this.show();
        this.window.add_toast(new Adw.Toast({title: fill(_('Profile “{name}” saved'), {name}), use_markup: false}));
    }

    _saveAs() {
        const entry = new Gtk.Entry({placeholder_text: _('Profile name'), max_length: 40, activates_default: true});
        const problem = new Gtk.Label({css_classes: ['error'], visible: false});
        const box = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 8});
        box.append(entry);
        box.append(problem);
        const dialog = new Adw.MessageDialog({transient_for: this.window, modal: true, heading: _('Save as a new profile'), extra_child: box});
        dialog.add_response('cancel', _('Cancel'));
        dialog.add_response('save', _('Save'));
        dialog.set_response_appearance('save', Adw.ResponseAppearance.SUGGESTED);
        dialog.set_default_response('save');
        dialog.set_response_enabled('save', false);
        const free = () => entry.text.trim() !== '' && !this.profiles.isTaken(this.settings, entry.text.trim());
        entry.connect('changed', () => {
            problem.visible = entry.text.trim() !== '' && !free();
            problem.label = fill(_('“{name}” already exists.'), {name: entry.text.trim()});
            dialog.set_response_enabled('save', free());
        });
        dialog.connect('response', (_, response) => {
            if (response === 'save' && free())
                this.save(entry.text.trim());
        });
        dialog.present();
        entry.grab_focus();
    }

    _confirm(heading, body, label, action) {
        const dialog = new Adw.MessageDialog({transient_for: this.window, modal: true, heading, body});
        dialog.add_response('cancel', _('Cancel'));
        dialog.add_response('go', label);
        dialog.set_response_appearance('go', Adw.ResponseAppearance.DESTRUCTIVE);
        dialog.connect('response', (_, response) => response === 'go' && action());
        dialog.present();
    }
}
