// Einstellungsseite für die Programmgruppen.
import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';
import {colorRow} from './color-row.js';
import * as Groups from './groups.js';
import {_, fill, n_} from './i18n.js';
import {ProfileList, addTabs, button} from './profile-list.js';
import {groupProfiles} from './profiles.js';

export class GroupsPage {
    constructor(window, settings) {
        this.window = window;
        this.settings = settings;
        this.expanded = new Set();
        this.page = new Adw.PreferencesPage({title: _('Groups'), icon_name: 'view-grid-symbolic'});
        this.list = new Adw.PreferencesGroup({title: _('App groups'), description: _('Expand to rename and sort.')});
        const tools = new Gtk.Box({spacing: 6, valign: Gtk.Align.CENTER});
        this.pinButton = button(_('Add “Dash”'), () => this._addFavorites());
        tools.append(this.pinButton);
        tools.append(button(_('New folder'), () => this._askName(), 'suggested-action'));
        this.list.set_header_suffix(tools);
        this.rows = [];
        this.profiles = new ProfileList(window, settings, groupProfiles, {
            title: _('Group profiles'), description: _('Saves the names, order and apps of all groups. In your own profiles, every change is saved immediately. Your dashboard stays as it is.'),
            loaded: () => {
                this.expanded.clear();
                this._load();
            },
        });
        const favorites = new Adw.PreferencesGroup({title: 'Dash'});
        const synced = new Adw.SwitchRow({title: _('Sync the “Dash” folder with the dashboard'), subtitle: _('Off: whatever you remove, move or sort in the “Dash” folder stays unchanged in the dashboard.')});
        settings.bind('sync-favorites', synced, 'active', Gio.SettingsBindFlags.DEFAULT);
        settings.connect('changed::sync-favorites', () => this._load());
        favorites.add(synced);
        const visibility = new Adw.SpinRow({title: _('Visibility when dimmed'), subtitle: _('In percent. Right-click the “Dash” folder in Launch Deck to dim it.'), adjustment: new Gtk.Adjustment({lower: 5, upper: 100, step_increment: 5, page_increment: 10})});
        settings.bind('dash-visibility', visibility, 'value', Gio.SettingsBindFlags.DEFAULT);
        favorites.add(visibility);
        const moving = new Adw.PreferencesGroup({title: _('Moving groups'), description: _('In Launch Deck, hold Alt and drag the name of a group, above its apps or in the bar at the bottom.')});
        const ways = ['ruecken', 'strich'];
        const way = new Adw.ComboRow({title: _('While dragging'), model: Gtk.StringList.new([_('Groups move aside immediately'), _('A line marks the new place')]), selected: ways.indexOf(settings.get_string('group-drag'))});
        way.connect('notify::selected', () => settings.set_string('group-drag', ways[way.selected]));
        moving.add(way);
        addTabs(this.page, [[_('Current groups'), [this.list, moving, favorites]], [_('Group profiles'), [this.profiles.group]]]);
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
        const ids = (group.favorites ? Groups.favoriteApps(this.settings, group) : group.apps).filter(id => this.apps.has(id));
        const items = Groups.arrange(ids, group.subs);
        const row = new Adw.ExpanderRow({title: Groups.title(group.name), use_markup: false, subtitle: [n_('{count} app', '{count} apps', ids.length), group.hidden ? _('hidden') : ''].filter(Boolean).join(' · '), expanded: this.expanded.has(group.name)});
        row.connect('notify::expanded', () => this.expanded[row.expanded ? 'add' : 'delete'](group.name));
        const move = step => {
            this.groups.splice(index, 1);
            this.groups.splice(index + step, 0, group);
            this._save();
        };
        const shown = new Gtk.Switch({active: !group.hidden, valign: Gtk.Align.CENTER});
        shown.update_property([Gtk.AccessibleProperty.LABEL], [fill(_('Show {name}'), {name: Groups.title(group.name)})]);
        shown.connect('notify::active', () => {
            group.hidden = !shown.active;
            this._save();
        });
        const box = new Gtk.Box({spacing: 8, margin_end: 6});
        box.append(new Gtk.Label({label: _('Show'), css_classes: ['dim-label']}));
        box.append(shown);
        row.add_suffix(box);
        const name = new Adw.EntryRow({title: _('Group name'), text: Groups.title(group.name), show_apply_button: true});
        name.connect('apply', () => this._rename(group, name.text.trim()));
        if (!fresh)
            row.add_row(name);
        const order = new Adw.ActionRow({title: _('Order')});
        for (const [title, step, possible] of [[_('Move up'), -1, index > 0], [_('Move down'), 1, index < this.groups.length - 1]]) {
            const shift = button(title, () => move(step));
            shift.sensitive = possible;
            order.add_suffix(shift);
        }
        row.add_row(order);
        row.add_row(this._colorRow(group));
        const targets = this.groups.filter(other => other !== group);
        // Zeilen erst beim Aufklappen bauen, sonst öffnet das Fenster träge
        const build = () => {
            items.forEach(({id, sub, ids: members}, at) => {
                if (!sub) {
                    row.add_row(this._appRow(id, group, targets, items.map(({first}) => first), at));
                    return;
                }
                members.forEach((member, i) => row.add_row(this._appRow(member, group, targets, members, i, sub)));
            });
            if (!group.favorites && !fresh) {
                const remove = new Adw.ActionRow({title: _('Delete group'), subtitle: _('Its apps go to “Unsorted”.')});
                remove.add_suffix(button(_('Delete'), () => {
                    this.groups.splice(index, 1);
                    this._save();
                }, 'destructive-action'));
                row.add_row(remove);
            }
        };
        if (row.expanded) {
            build();
        } else {
            const id = row.connect('notify::expanded', () => {
                row.disconnect(id);
                build();
            });
        }
        return row;
    }

    /** ids: was daneben liegt, je Unterordner nur ein Programm. sub: Unterordner, in dem das Programm liegt. */
    _appRow(id, group, targets, ids, at, sub = null) {
        const app = this.apps.get(id);
        const row = new Adw.ActionRow({title: app.get_name(), use_markup: false, title_lines: 2});
        if (sub)
            row.subtitle = fill(_('Subfolder {name}'), {name: sub});
        row.add_prefix(new Gtk.Image({gicon: app.get_icon(), pixel_size: 28}));
        // Angeheftete Programme stehen auch in ihrer Gruppe. Nur wer sie unter den Favoriten verschiebt, nimmt sie dort heraus.
        const place = (name, before = null, into = null) => {
            Groups.move(this.settings, [id], name, {before, into, unpin: group.favorites === true});
            this._saved();
        };
        const arrows = new Gtk.Box({css_classes: ['linked'], valign: Gtk.Align.CENTER});
        for (const [icon_name, tooltip_text, possible, before] of [['go-up-symbolic', _('Move up'), at > 0, ids[at - 1]], ['go-down-symbolic', _('Move down'), at < ids.length - 1, ids[at + 2] ?? null]]) {
            const arrow = new Gtk.Button({icon_name, tooltip_text, sensitive: possible});
            arrow.connect('clicked', () => place(group.name, before, sub));
            arrows.append(arrow);
        }
        row.add_suffix(arrows);
        const choice = new Gtk.DropDown({model: Gtk.StringList.new([_('Move'), ...targets.map(target => Groups.title(target.name))]), valign: Gtk.Align.CENTER});
        choice.connect('notify::selected', () => {
            const target = targets[choice.selected - 1];
            if (target)
                place(target.name);
        });
        row.add_suffix(choice);
        if (group.name !== Groups.NEW_GROUP || group.favorites) {
            const remove = new Gtk.Button({icon_name: 'user-trash-symbolic', valign: Gtk.Align.CENTER});
            remove.connect('clicked', () => place(Groups.NEW_GROUP));
            remove.tooltip_text = group.favorites && this.settings.get_boolean('sync-favorites') ? _('Remove from the dashboard too and put into “Unsorted”') : _('Remove from the folder and put into “Unsorted”');
            row.add_suffix(remove);
        }
        return row;
    }

    _toast(title) {
        this.window.add_toast(new Adw.Toast({title, use_markup: false}));
    }

    _rename(group, name) {
        name = Groups.key(name.slice(0, 40).trim());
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
        const entry = new Gtk.Entry({placeholder_text: _('Folder name'), max_length: 40, activates_default: true});
        const dialog = new Adw.MessageDialog({transient_for: this.window, modal: true, heading: _('New folder'), extra_child: entry});
        dialog.add_response('cancel', _('Cancel'));
        dialog.add_response('add', _('Create'));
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
        this.groups.unshift({name: Groups.freeName(this.groups, Groups.DASH), favorites: true, apps: [], hidden: false});
        this._save();
    }
}
