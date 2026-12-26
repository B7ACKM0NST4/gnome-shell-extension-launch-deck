// Einstellungsseite für Extensions, die mit dem Launch Deck zusammenarbeiten.
import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';
import {button} from './profile-list.js';

// link: Adresse der veröffentlichten Extension; leer blendet den Knopf aus
const COMPANIONS = [
    {uuid: 'grid-workspace-mover@andi.local', name: 'Grid Workspace Mover', description: 'Verschiebt Arbeitsflächen durch Ziehen, auch oben im Launch Deck. Deckkraft und Animationsdauer aus ihren Einstellungen gelten dort ebenso.', link: ''},
];
const ENABLED = 1; // ExtensionState der Shell

export class CompanionsPage {
    constructor(window) {
        this.window = window;
        this.page = new Adw.PreferencesPage({title: 'Erweiterungen', icon_name: 'application-x-addon-symbolic'});
        const group = new Adw.PreferencesGroup({title: 'Kompatible Extensions', description: 'Diese Extensions erweitern das Launch Deck. Sie werden getrennt installiert.'});
        COMPANIONS.forEach(companion => group.add(this._row(companion)));
        this.page.add(group);
    }

    _row({uuid, name, description, link}) {
        const row = new Adw.ExpanderRow({title: name, subtitle: description, use_markup: false, expanded: true});
        const active = new Adw.SwitchRow({title: 'Eingeschaltet', subtitle: 'Wird geprüft …', sensitive: false});
        const options = new Adw.ActionRow({title: 'Einstellungen', subtitle: 'Öffnet das Fenster dieser Extension und schließt dieses hier', sensitive: false});
        options.add_suffix(button('Öffnen', () => {
            // Die Shell zeigt immer nur ein Einstellungsfenster
            this.window.close();
            this._call('LaunchExtensionPrefs', uuid).catch(error => console.warn(`Launch Deck: ${error.message}`));
        }));
        row.add_row(active);
        row.add_row(options);
        if (link) {
            const site = new Adw.ActionRow({title: 'Webseite', subtitle: link, use_markup: false});
            site.add_suffix(button('Öffnen', () => new Gtk.UriLauncher({uri: link}).launch(this.window, null, null)));
            row.add_row(site);
        }
        let reading = false;
        const read = async () => {
            let info = {};
            try {
                [info] = await this._call('GetExtensionInfo', uuid);
            } catch (error) {
                console.warn(`Launch Deck: ${error.message}`);
            }
            const installed = info.uuid === uuid;
            const version = info['version-name'] ?? info.version;
            reading = true;
            active.active = installed && info.state === ENABLED;
            reading = false;
            active.sensitive = installed;
            options.sensitive = installed && info.hasPrefs === true;
            active.subtitle = !installed ? 'Nicht installiert' : info.error ? `Fehler: ${info.error}` : version ? `Version ${version}` : 'Installiert';
        };
        active.connect('notify::active', async () => {
            if (reading)
                return;
            try {
                await this._call(active.active ? 'EnableExtension' : 'DisableExtension', uuid);
                await new Promise(resolve => GLib.timeout_add(GLib.PRIORITY_DEFAULT, 500, () => {
                    resolve();
                    return GLib.SOURCE_REMOVE;
                }));
            } catch (error) {
                this.window.add_toast(new Adw.Toast({title: error.message, use_markup: false}));
            }
            read();
        });
        read();
        return row;
    }

    /** Fragt die Shell und gibt die Antwort als gewöhnliche Werte zurück. */
    _call(method, uuid) {
        return new Promise((resolve, reject) => {
            Gio.DBus.session.call('org.gnome.Shell', '/org/gnome/Shell', 'org.gnome.Shell.Extensions', method, new GLib.Variant('(s)', [uuid]), null, Gio.DBusCallFlags.NONE, 5000, null, (bus, result) => {
                try {
                    resolve(bus.call_finish(result).recursiveUnpack());
                } catch (error) {
                    reject(error);
                }
            });
        });
    }
}
