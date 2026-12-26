// Einstellungsseite für die Farben und Farbprofile.
import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gtk from 'gi://Gtk';
import {ProfileList, addTabs} from './profile-list.js';
import {colorProfiles} from './profiles.js';
import * as Style from './style.js';

const toRgba = hex => {
    const color = new Gdk.RGBA();
    color.parse(hex);
    return color;
};
const toHex = color => `#${[color.red, color.green, color.blue].map(c => Math.round(c * 255).toString(16).padStart(2, '0')).join('')}`;

export class ColorsPage {
    constructor(window, settings) {
        this.page = new Adw.PreferencesPage({title: 'Farben', icon_name: 'applications-graphics-symbolic'});
        const group = new Adw.PreferencesGroup({title: 'Aktuelle Farben', description: 'Gelten nur für das Launch Deck und wirken sofort.'});
        const reset = new Gtk.Button({label: 'Standardfarben', valign: Gtk.Align.CENTER});
        reset.connect('clicked', () => {
            Object.keys(Style.COLORS).forEach(name => settings.reset(`color-${name}`));
            changed();
        });
        group.set_header_suffix(reset);
        const changed = () => {
            colorProfiles.keep(settings);
            profiles.show();
        };
        const warning = new Adw.ActionRow({title: 'Schlecht lesbar', icon_name: 'dialog-warning-symbolic'});
        const buttons = {};
        const sync = () => {
            const now = Style.colors(settings);
            for (const [name, button] of Object.entries(buttons)) {
                if (toHex(button.rgba) !== now[name].toLowerCase())
                    button.rgba = toRgba(now[name]);
            }
            const {label, value} = Style.weakestContrast(now);
            warning.visible = value < 4.5;
            warning.subtitle = `${label}: Kontrast ${value.toFixed(1).replace('.', ',')}, empfohlen sind mindestens 4,5.`;
        };
        for (const [name, title] of Object.entries(Style.COLORS)) {
            const button = new Gtk.ColorDialogButton({dialog: new Gtk.ColorDialog({title, with_alpha: false}), rgba: toRgba(Style.colors(settings)[name]), valign: Gtk.Align.CENTER});
            button.connect('notify::rgba', () => {
                const hex = toHex(button.rgba);
                if (hex === Style.colors(settings)[name].toLowerCase())
                    return;
                settings.set_string(`color-${name}`, hex);
                changed();
            });
            buttons[name] = button;
            const row = new Adw.ActionRow({title, activatable_widget: button});
            row.add_suffix(button);
            group.add(row);
            settings.connect(`changed::color-${name}`, sync);
        }
        group.add(warning);
        sync();
        const profiles = new ProfileList(window, settings, colorProfiles, {
            title: 'Farbprofile', description: 'Speichert alle Farben unter einem Namen. In eigenen Profilen wird jede Änderung sofort mitgespeichert.', loaded: sync,
        });
        addTabs(this.page, [['Aktuelle Farben', [group]], ['Farbprofile', [profiles.group]]]);
    }
}
