// Einstellungsseite für die Farben und Farbprofile.
import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gtk from 'gi://Gtk';
import {_, fill} from './i18n.js';
import {ProfileList, addTabs} from './profile-list.js';
import {colorProfiles} from './profiles.js';
import * as Style from './style.js';

const toRgba = hex => {
    const color = new Gdk.RGBA();
    color.parse(hex);
    return color;
};
const toHex = color => `#${[color.red, color.green, color.blue].map(c => Math.round(c * 255).toString(16).padStart(2, '0')).join('')}`;
const decimal = value => value.toLocaleString(undefined, {minimumFractionDigits: 1, maximumFractionDigits: 1});

export class ColorsPage {
    constructor(window, settings) {
        this.page = new Adw.PreferencesPage({title: _('Colors'), icon_name: 'applications-graphics-symbolic'});
        const group = new Adw.PreferencesGroup({title: _('Current colors'), description: _('Only apply to Launch Deck and take effect immediately.')});
        const reset = new Gtk.Button({label: _('Default colors'), valign: Gtk.Align.CENTER});
        reset.connect('clicked', () => {
            Object.keys(Style.COLORS).forEach(name => settings.reset(`color-${name}`));
            changed();
        });
        group.set_header_suffix(reset);
        const changed = () => {
            colorProfiles.keep(settings);
            profiles.show();
        };
        const warning = new Adw.ActionRow({title: _('Hard to read'), icon_name: 'dialog-warning-symbolic'});
        const buttons = {};
        const sync = () => {
            const now = Style.colors(settings);
            for (const [name, button] of Object.entries(buttons)) {
                if (toHex(button.rgba) !== now[name].toLowerCase())
                    button.rgba = toRgba(now[name]);
            }
            const {label, value} = Style.weakestContrast(now);
            warning.visible = value < 4.5;
            warning.subtitle = fill(_('{pair}: contrast {value}, at least {minimum} is recommended.'), {pair: label, value: decimal(value), minimum: decimal(4.5)});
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
            title: _('Color profiles'), description: _('Saves all colors under one name. In your own profiles, every change is saved immediately.'), loaded: sync,
        });
        addTabs(this.page, [[_('Current colors'), [group]], [_('Color profiles'), [profiles.group]]]);
    }
}
