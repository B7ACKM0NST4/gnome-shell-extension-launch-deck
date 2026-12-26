// Einstellungsseite für die Programmgruppen.
import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';
import {colorRow} from './color-row.js';
import * as Groups from './groups.js';
import {ProfileList, addTabs, button} from './profile-list.js';
import {groupProfiles} from './profiles.js';

export class GroupsPage {
    constructor(window, settings) {
        this.window = window;
        this.settings = settings;
        this.expanded = new Set();
        this.page = new Adw.PreferencesPage({title: 'Gruppen', icon_name: 'view-grid-symbolic'});
        this.list = new Adw.PreferencesGroup({title: 'Programmgruppen', description: 'Zum Umbenennen und Einsortieren aufklappen.'});
        const tools = new Gtk.Box({spacing: 6, valign: Gtk.Align.CENTER});
        this.pinButton = button('Favoriten hinzufügen', () => this._addFavorites());
        tools.append(this.pinButton);
        tools.append(button('Neuer Ordner', () => this._askName(), 'suggested-action'));
        this.list.set_header_suffix(tools);
        this.rows = [];
        this.profiles = new ProfileList(window, settings, groupProfiles, {
            title: 'Gruppenprofile', description: 'Speichert Namen, Reihenfolge und Programme aller Gruppen. In eigenen Profilen wird jede Änderung sofort mitgespeichert. Dein Dashboard bleibt dabei, wie es ist.',
            loaded: () => {
                this.expanded.clear();
                this._load();
            },
        });
        const favorites = new Adw.PreferencesGroup({title: 'Favoriten'});
        const synced = new Adw.SwitchRow({title: 'Favoriten mit dem Dashboard abgleichen', subtitle: 'Aus: Was du im Favoriten-Ordner entfernst, verschiebst oder sortierst, bleibt im Dashboard unverändert.'});
        settings.bind('sync-favorites', synced, 'active', Gio.SettingsBindFlags.DEFAULT);
        settings.connect('changed::sync-favorites', () => this._load());
        favorites.add(synced);
        addTabs(this.page, [['Aktuelle Gruppen', [this.list, favorites]], ['Gruppenprofile', [this.profiles.group]]]);
        this._load();
    }

    // ---------- Gruppen ----------
    _load() {
        this.apps = Groups.installed();
        this.groups = Groups.load(this.settings, this.apps);
        this._show();
    }

    _save() {
        Groups.save(this.settings, this.groups);
        this._saved();
    }

    _saved() {
        groupProfiles.keep(this.settings);
        this._load();
    }

    _show() {
        // Die Liste wird neu gebaut, der Blick soll dabei an derselben Stelle bleiben
        const scroll = this.page.get_first_child()?.vadjustment;
        const place = scroll?.value ?? 0;
        this.profiles.show();
        this.pinButton.visible = !this.groups.some(group => group.favorites);
        this.rows.forEach(row => this.list.remove(row));
        this.rows = this.groups.map((group, index) => this._groupRow(group, index));
        this.rows.forEach(row => this.list.add(row));
        GLib.idle_add(GLib.PRIORITY_LOW, () => {
            if (scroll)
                scroll.value = place;
            return GLib.SOURCE_REMOVE;
        });
    }

    _groupRow(group, index) {
        const fresh = group.name === Groups.NEW_GROUP && !group.favorites;
        const ids = group.favorites ? Groups.favoriteApps(this.settings, group).filter(id => this.apps.has(id)) : group.apps.filter(id => this.apps.has(id));
        const row = new Adw.ExpanderRow({title: group.name, use_markup: false, subtitle: `${ids.length} ${ids.length === 1 ? 'Programm' : 'Programme'}${group.hidden ? ', ausgeblendet' : ''}`, expanded: this.expanded.has(group.name)});
        row.connect('notify::expanded', () => this.expanded[row.expanded ? 'add' : 'delete'](group.name));
        const move = step => {
            this.groups.splice(index, 1);
            this.groups.splice(index + step, 0, group);
            this._save();
        };
        const shown = new Gtk.Switch({active: !group.hidden, valign: Gtk.Align.CENTER});
        shown.update_property([Gtk.AccessibleProperty.LABEL], [`${group.name} anzeigen`]);
        shown.connect('notify::active', () => {
            group.hidden = !shown.active;
            this._save();
        });
        const box = new Gtk.Box({spacing: 8, margin_end: 6});
        box.append(new Gtk.Label({label: 'Anzeigen', css_classes: ['dim-label']}));
        box.append(shown);
        row.add_suffix(box);
        const name = new Adw.EntryRow({title: 'Name der Gruppe', text: group.name, show_apply_button: true});
        name.connect('apply', () => this._rename(group, name.text.trim()));
        if (!fresh)
            row.add_row(name);
        const order = new Adw.ActionRow({title: 'Reihenfolge'});
        for (const [title, step, possible] of [['Nach oben', -1, index > 0], ['Nach unten', 1, index < this.groups.length - 1]]) {
            const shift = button(title, () => move(step));
            shift.sensitive = possible;
            order.add_suffix(shift);
        }
        row.add_row(order);
        row.add_row(this._colorRow(group));
        const targets = this.groups.filter(other => other !== group);
        // Zeilen erst beim Aufklappen bauen, sonst öffnet das Fenster träge
        const fill = () => {
            ids.forEach((id, at) => row.add_row(this._appRow(id, group, targets, ids, at)));
            if (!group.favorites && !fresh) {
                const remove = new Adw.ActionRow({title: 'Gruppe löschen', subtitle: 'Ihre Programme landen in „Unsortiert“.'});
                remove.add_suffix(button('Löschen', () => {
                    this.groups.splice(index, 1);
                    this._save();
                }, 'destructive-action'));
                row.add_row(remove);
            }
        };
        if (row.expanded) {
            fill();
        } else {
            const id = row.connect('notify::expanded', () => {
                row.disconnect(id);
                fill();
            });
        }
        return row;
    }

    _appRow(id, group, targets, ids, at) {
        const app = this.apps.get(id);
        const row = new Adw.ActionRow({title: app.get_name(), use_markup: false, title_lines: 2});
        row.add_prefix(new Gtk.Image({gicon: app.get_icon(), pixel_size: 28}));
        // Angeheftete Programme stehen auch in ihrer Gruppe. Nur wer sie unter den Favoriten verschiebt, nimmt sie dort heraus.
        const place = (name, before = null) => {
            Groups.move(this.settings, [id], name, {before, unpin: group.favorites === true});
            this._saved();
        };
        const arrows = new Gtk.Box({css_classes: ['linked'], valign: Gtk.Align.CENTER});
        for (const [icon_name, tooltip_text, possible, before] of [['go-up-symbolic', 'Nach oben', at > 0, ids[at - 1]], ['go-down-symbolic', 'Nach unten', at < ids.length - 1, ids[at + 2] ?? null]]) {
            const arrow = new Gtk.Button({icon_name, tooltip_text, sensitive: possible});
            arrow.connect('clicked', () => place(group.name, before));
            arrows.append(arrow);
        }
        row.add_suffix(arrows);
        const choice = new Gtk.DropDown({model: Gtk.StringList.new(['Verschieben', ...targets.map(target => target.name)]), valign: Gtk.Align.CENTER});
        choice.connect('notify::selected', () => {
            const target = targets[choice.selected - 1];
            if (target)
                place(target.name);
        });
        row.add_suffix(choice);
        if (group.name !== Groups.NEW_GROUP || group.favorites) {
            const remove = new Gtk.Button({icon_name: 'user-trash-symbolic', valign: Gtk.Align.CENTER});
            remove.connect('clicked', () => place(Groups.NEW_GROUP));
            remove.tooltip_text = group.favorites && this.settings.get_boolean('sync-favorites') ? 'Auch aus dem Dashboard nehmen und in „Unsortiert“ legen' : 'Aus dem Ordner nehmen und in „Unsortiert“ legen';
            row.add_suffix(remove);
        }
        return row;
    }

    _toast(title) {
        this.window.add_toast(new Adw.Toast({title, use_markup: false}));
    }

    _rename(group, name) {
        name = name.slice(0, 40).trim();
        const problem = Groups.nameProblem(this.groups, group, name);
        if (problem) {
            this._toast(problem);
            return;
        }
        if (this.expanded.delete(group.name))
            this.expanded.add(name);
        group.name = name;
        this._save();
    }

    _askName() {
        const entry = new Gtk.Entry({placeholder_text: 'Name des Ordners', max_length: 40, activates_default: true});
        const dialog = new Adw.MessageDialog({transient_for: this.window, modal: true, heading: 'Neuer Ordner', extra_child: entry});
        dialog.add_response('cancel', 'Abbrechen');
        dialog.add_response('add', 'Anlegen');
        dialog.set_response_appearance('add', Adw.ResponseAppearance.SUGGESTED);
        dialog.set_default_response('add');
        dialog.connect('response', (_, response) => response === 'add' && this._add(entry.text.trim() || undefined));
        dialog.present();
        entry.grab_focus();
    }

    _add(wanted) {
        this.expanded.add(Groups.add(this.settings, wanted));
        this._saved();
    }

    _colorRow(group) {
        return colorRow(this.window, this.settings, group.color, color => {
            group.color = color;
            this._save();
        });
    }

    _addFavorites() {
        let name = 'Favoriten';
        for (let i = 2; this.groups.some(group => group.name === name); i++)
            name = `Favoriten ${i}`;
        this.groups.unshift({name, favorites: true, apps: [], hidden: false});
        this._save();
    }
}
