import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {ColorsPage} from './lib/colors-page.js';
import {CompanionsPage} from './lib/companions-page.js';
import {GroupsPage} from './lib/groups-page.js';
import {InfoPage} from './lib/info-page.js';
import {MotionPage} from './lib/motion-page.js';
import * as Style from './lib/style.js';

const {DEFAULT} = Gio.SettingsBindFlags;
const CHOICES = [
    ['click', 'Klick auf eine Fläche', 'Beim Wählen wechselt der Doppelklick.', {ziel: 'Als Ziel wählen', wechseln: 'Direkt wechseln'}],
    ['after-launch', 'Nach dem Klick auf ein Programm', 'Umschalt+Enter kehrt das einmalig um.', {wechseln: 'Zur Fläche wechseln', bleiben: 'Im Launch Deck bleiben'}],
    ['line', 'Suchleiste und Leitung', 'Versetzt: Leiste weiter oben, Leitung sichtbar darunter', {versetzt: 'Versetzt', dahinter: 'Auf einer Höhe'}],
    ['size', 'Größe der Programme', '', {klein: 'Klein', mittel: 'Mittel', gross: 'Groß'}],
];
const PATH = [
    ['line-path', 'Verlauf bei den Programmen', '„In den Lücken“ führt die Leitung zwischen den Programmen hindurch.', {hinten: 'Dahinter', oben: 'Darüber', luecken: 'In den Lücken'}],
];
const MOTION = [
    ['animation', 'Tempo', '„Aus“ schaltet alle Animationen ab, auch die unten ausgewählten.', {aus: 'Aus', schnell: 'Schnell', normal: 'Normal', langsam: 'Langsam'}],
];

export default class LaunchDeckPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        window.set_default_size(960, 780); // schmaler rutscht die Leiste mit den sechs Tabs nach unten
        window.add(this._general(settings));
        const slider = ({changed, ...options}) => {
            const {row, scale} = this._slider(options);
            scale.connect('value-changed', () => changed(Math.round(scale.get_value())));
            return row;
        };
        window.add(new MotionPage(window, settings, {tempo: this._choices(settings, MOTION)[0], slider}).page);
        window.add(new ColorsPage(window, settings).page);
        window.add(new GroupsPage(window, settings).page);
        window.add(new CompanionsPage(window).page);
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
        const page = new Adw.PreferencesPage({title: 'Allgemein', icon_name: 'preferences-system-symbolic'});
        const pulse = new Adw.PreferencesGroup({title: 'Leitung', description: 'Die Leitung zeigt vom gewählten Programm auf seine Arbeitsfläche.'});
        const line = new Adw.SwitchRow({title: 'Leitung anzeigen'});
        settings.bind('show-line', line, 'active', DEFAULT);
        pulse.add(line);
        const [path] = this._choices(settings, PATH);
        pulse.add(path);
        const speed = this._scale(settings, 'pulse-speed', 'Tempo der Punkte', 'In Prozent, bei 0 stehen sie still', 300, 5, [[0, 'still'], [100, 'normal'], [300, 'schnell']]);
        pulse.add(speed);
        const dots = new Adw.SpinRow({title: 'Anzahl der Punkte', subtitle: 'Bei 0 bleibt nur die Linie', adjustment: new Gtk.Adjustment({lower: 0, upper: 30, step_increment: 1, page_increment: 5})});
        settings.bind('pulse-dots', dots, 'value', DEFAULT);
        pulse.add(dots);
        for (const row of [path, speed, dots])
            line.bind_property('active', row, 'sensitive', GObject.BindingFlags.SYNC_CREATE);
        page.add(pulse);

        const numbers = new Adw.PreferencesGroup({title: 'Nummern der Arbeitsflächen'});
        const keep = new Adw.SwitchRow({title: 'Nummern beim Verschieben behalten', subtitle: 'Aus: Die Flächen heißen der Reihe nach immer 1 bis x.'});
        settings.bind('keep-numbers', keep, 'active', DEFAULT);
        numbers.add(keep);
        const renumber = new Adw.ActionRow({title: 'Nummern zurücksetzen', subtitle: 'Die Flächen bleiben, wo sie sind, und zählen wieder von 1 bis x.'});
        const reset = new Gtk.Button({label: 'Zurücksetzen', valign: Gtk.Align.CENTER});
        reset.connect('clicked', () => settings.reset('workspace-numbers'));
        renumber.add_suffix(reset);
        numbers.add(renumber);
        keep.bind_property('active', renumber, 'sensitive', GObject.BindingFlags.SYNC_CREATE);
        page.add(numbers);

        const look = new Adw.PreferencesGroup({title: 'Darstellung und Bedienung'});
        look.add(this._scale(settings, 'curve', 'Krümmung', '', Style.CURVE_MAX, 1, [[0, 'flach'], [50, null], [100, null], [Style.CURVE_MAX, '180°']]));
        look.add(this._scale(settings, 'side-fade', 'Transparenz an den Seiten', 'Unabhängig von der Krümmung', 100, 1, [[0, 'keine'], [100, 'stark']]));
        this._choices(settings, CHOICES).forEach(row => look.add(row));
        const loop = new Adw.SwitchRow({title: 'Gruppen endlos drehen', subtitle: 'Nach der letzten Gruppe kommt wieder die erste, in beide Richtungen.'});
        settings.bind('loop', loop, 'active', DEFAULT);
        look.add(loop);
        const scroll = new Adw.SwitchRow({title: 'Scrollrichtung umkehren', subtitle: 'Gilt für das Mausrad über den Programmen und den Arbeitsflächen.'});
        settings.bind('reverse-scroll', scroll, 'active', DEFAULT);
        look.add(scroll);
        const search = new Adw.SwitchRow({title: 'Suchleiste anzeigen', subtitle: 'Ausgeblendet erscheint sie nur beim Suchen, Umbenennen und Auswählen. Geht auch mit dem Auge oben rechts.'});
        settings.bind('show-search', search, 'active', DEFAULT);
        look.add(search);
        const related = new Adw.SwitchRow({title: 'Verwandte Programme finden', subtitle: 'Die Suche beachtet auch die Suchbegriffe der Programme: „Discord“ findet Vesktop. Aus: Nur der Name zählt.'});
        settings.bind('search-keywords', related, 'active', DEFAULT);
        look.add(related);
        const controls = new Adw.SwitchRow({title: 'Einstellungen im Launch Deck anzeigen', subtitle: 'Regler und Auswahl unten, Zahnräder an den Ordnern; der Schalter dafür bleibt immer sichtbar.'});
        settings.bind('show-controls', controls, 'active', DEFAULT);
        look.add(controls);
        const menu = new Adw.SwitchRow({title: 'Ordnermenü', subtitle: 'Rechtsklick auf ein Programm verschiebt es in einen anderen Ordner oder fügt es zum Dashboard hinzu.'});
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
