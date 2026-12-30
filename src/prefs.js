import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {ColorsPage} from './lib/colors-page.js';
import {CompanionsPage} from './lib/companions-page.js';
import {GroupsPage} from './lib/groups-page.js';
import {_} from './lib/i18n.js';
import {InfoPage} from './lib/info-page.js';
import {MotionPage} from './lib/motion-page.js';
import * as Style from './lib/style.js';

const {DEFAULT} = Gio.SettingsBindFlags;
const CHOICES = [
    ['click', _('Click on a workspace'), _('When clicking selects, a double-click switches.'), {ziel: _('Select as target'), wechseln: _('Switch right away')}],
    ['after-launch', _('After clicking an app'), _('Shift+Enter reverses this once.'), {wechseln: _('Go to workspace'), bleiben: _('Stay in Launch Deck')}],
    ['subfolder-view', _('Opening subfolders'), _('Drag one app onto another to create one.'), {halbrund: _('Between the apps'), feld: _('In a panel')}],
    ['subfolder-launch', _('After middle-clicking a subfolder'), _('The middle mouse button opens all apps in it.'), {wechseln: _('Go to workspace'), bleiben: _('Stay in Launch Deck')}],
    ['line', _('Search bar and line'), _('Offset: bar further up, line visible below it'), {versetzt: _('Offset'), dahinter: _('Same height')}],
    ['size', _('App size'), '', {klein: _('Small'), mittel: _('Medium'), gross: _('Large')}],
];
const PATH = [
    ['line-path', _('Path near the apps'), _('“Through the gaps” runs the line between the apps.'), {hinten: _('Behind'), oben: _('On top'), luecken: _('Through the gaps')}],
];
const MOTION = [
    ['animation', _('Speed'), _('“Off” turns off all animations, including those selected below.'), {aus: _('Off'), schnell: _('Fast'), normal: _('Normal'), langsam: _('Slow')}],
];

export default class LaunchDeckPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        window.set_default_size(1040, 780); // schmaler rutscht die Leiste mit den sechs Tabs nach unten
        window.add(this._general(settings));
        const slider = ({changed, ...options}) => {
            const {row, scale} = this._slider(options);
            scale.connect('value-changed', () => changed(Math.round(scale.get_value())));
            return row;
        };
        window.add(new MotionPage(window, settings, {tempo: this._choices(settings, MOTION)[0], slider}).page);
        window.add(new ColorsPage(window, settings).page);
        window.add(new GroupsPage(window, settings).page);
        window.add(new CompanionsPage().page);
        window.add(new InfoPage(window, this).page);
    }

    /** Regler für einen Schlüssel der Einstellungen. */
    _scale(settings, key, title, subtitle, max, step, marks, min = 0) {
        const {row, scale} = this._slider({title, subtitle, min, max, step, marks});
        settings.bind(key, scale.adjustment, 'value', DEFAULT);
        return row;
    }

    /** Regler unter seinem Text, damit beide auch in schmalen Fenstern genug Platz haben. */
    _slider({title, subtitle, min, max, step, marks, value = min}) {
        const scale = new Gtk.Scale({adjustment: new Gtk.Adjustment({lower: min, upper: max, value, step_increment: step, page_increment: step * 5}), digits: 0, draw_value: true, value_pos: Gtk.PositionType.RIGHT, hexpand: true});
        scale.update_property([Gtk.AccessibleProperty.LABEL], [title]);
        marks.forEach(([place, text]) => scale.add_mark(place, Gtk.PositionType.BOTTOM, text));
        const box = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, margin_top: 10, margin_bottom: 8, margin_start: 12, margin_end: 12});
        box.append(new Gtk.Label({label: title, xalign: 0, wrap: true}));
        if (subtitle)
            box.append(new Gtk.Label({label: subtitle, xalign: 0, wrap: true, css_classes: ['caption', 'dim-label']}));
        box.append(scale);
        return {scale, row: new Adw.PreferencesRow({title, use_markup: false, child: box, activatable: false})};
    }

    _general(settings) {
        const page = new Adw.PreferencesPage({title: _('General'), icon_name: 'preferences-system-symbolic'});
        const pulse = new Adw.PreferencesGroup({title: _('Line'), description: _('The line leads from the selected app to its workspace.')});
        const line = new Adw.SwitchRow({title: _('Show line')});
        settings.bind('show-line', line, 'active', DEFAULT);
        pulse.add(line);
        const [path] = this._choices(settings, PATH);
        pulse.add(path);
        const speed = this._scale(settings, 'pulse-speed', _('Speed of the dots'), _('In percent, at 0 they stand still'), 300, 5, [[0, _('still')], [100, _('normal')], [300, _('fast')]]);
        pulse.add(speed);
        const dots = new Adw.SpinRow({title: _('Number of dots'), subtitle: _('At 0 only the line remains'), adjustment: new Gtk.Adjustment({lower: 0, upper: 30, step_increment: 1, page_increment: 5})});
        settings.bind('pulse-dots', dots, 'value', DEFAULT);
        pulse.add(dots);
        for (const row of [path, speed, dots])
            line.bind_property('active', row, 'sensitive', GObject.BindingFlags.SYNC_CREATE);
        page.add(pulse);

        const numbers = new Adw.PreferencesGroup({title: _('Workspace numbers')});
        const keep = new Adw.SwitchRow({title: _('Keep numbers when moving'), subtitle: _('Off: workspaces are always numbered 1 to x in order.')});
        settings.bind('keep-numbers', keep, 'active', DEFAULT);
        numbers.add(keep);
        const renumber = new Adw.ActionRow({title: _('Reset numbers'), subtitle: _('The workspaces stay where they are and count from 1 to x again.')});
        const reset = new Gtk.Button({label: _('Reset'), valign: Gtk.Align.CENTER});
        reset.connect('clicked', () => settings.reset('workspace-numbers'));
        renumber.add_suffix(reset);
        numbers.add(renumber);
        keep.bind_property('active', renumber, 'sensitive', GObject.BindingFlags.SYNC_CREATE);
        page.add(numbers);

        const look = new Adw.PreferencesGroup({title: _('Appearance and controls')});
        look.add(this._scale(settings, 'curve', _('Curvature'), '', Style.CURVE_MAX, 1, [[0, _('flat')], [50, null], [100, null], [Style.CURVE_MAX, '180°']]));
        look.add(this._scale(settings, 'side-fade', _('Transparency at the sides'), _('Independent of the curvature'), 100, 1, [[0, _('none')], [100, _('strong')]]));
        this._choices(settings, CHOICES).forEach(row => look.add(row));
        const loop = new Adw.SwitchRow({title: _('Rotate groups endlessly'), subtitle: _('After the last group comes the first again, in both directions.')});
        settings.bind('loop', loop, 'active', DEFAULT);
        look.add(loop);
        const scroll = new Adw.SwitchRow({title: _('Reverse scroll direction'), subtitle: _('Applies to the mouse wheel over the apps and the workspaces.')});
        settings.bind('reverse-scroll', scroll, 'active', DEFAULT);
        look.add(scroll);
        const search = new Adw.SwitchRow({title: _('Show search bar'), subtitle: _('When hidden, it only appears while searching, renaming and selecting. The eye at the top right does the same.')});
        settings.bind('show-search', search, 'active', DEFAULT);
        look.add(search);
        const related = new Adw.SwitchRow({title: _('Find related apps'), subtitle: _('The search also uses the keywords of the apps: “Discord” finds Vesktop. Off: only the name counts.')});
        settings.bind('search-keywords', related, 'active', DEFAULT);
        look.add(related);
        const controls = new Adw.SwitchRow({title: _('Show settings in Launch Deck'), subtitle: _('Sliders and options at the bottom, gears on the folders; the switch for this always stays visible.')});
        settings.bind('show-controls', controls, 'active', DEFAULT);
        look.add(controls);
        const menu = new Adw.SwitchRow({title: _('Folder menu'), subtitle: _('Right-clicking an app moves it to another folder or adds it to the dashboard.')});
        settings.bind('app-menu', menu, 'active', DEFAULT);
        look.add(menu);
        page.add(look);
        return page;
    }

    _choices(settings, choices) {
        return choices.map(([key, title, subtitle, names]) => {
            const ids = Object.keys(names);
            const row = new Adw.ComboRow({title, subtitle, model: Gtk.StringList.new(Object.values(names)), selected: ids.indexOf(settings.get_string(key))});
            row.connect('notify::selected', () => settings.set_string(key, ids[row.selected]));
            return row;
        });
    }
}
