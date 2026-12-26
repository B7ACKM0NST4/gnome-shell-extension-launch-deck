// Einstellungsseite mit Logo, Version, Links des Entwicklers und kompatiblen Extensions.
import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

const DEVELOPER = 'B7ACKM0NST4';
const LINKS = [
    ['GitHub', 'https://github.com/B7ACKM0NST4'],
    ['Discord', 'https://discord.gg/Je5MWwAkPY'],
];
const LOGO_SIZE = 64;

export class InfoPage {
    constructor(window, {path, metadata}) {
        this.window = window;
        this.page = new Adw.PreferencesPage({title: 'Info', icon_name: 'help-about-symbolic'});
        this.page.add(this._header(path, metadata));
        this.page.add(this._developer());
        this.page.add(this._compatible());
    }

    /** Logo, darunter Name und Version, alles mittig. */
    _header(path, metadata) {
        const logo = Gtk.Image.new_from_file(`${path}/assets/developer-logo.png`);
        logo.pixel_size = LOGO_SIZE;
        const text = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL});
        text.append(new Gtk.Label({label: metadata.name, css_classes: ['title-3'], justify: Gtk.Justification.CENTER, wrap: true}));
        text.append(new Gtk.Label({label: `Version ${metadata['version-name']}`, css_classes: ['dim-label']}));
        const box = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 8});
        box.append(logo);
        box.append(text);
        const group = new Adw.PreferencesGroup();
        group.add(box);
        return group;
    }

    _developer() {
        const group = new Adw.PreferencesGroup();
        group.add(new Adw.ActionRow({title: 'Entwickler', subtitle: DEVELOPER, css_classes: ['property']}));
        for (const [title, uri] of LINKS) {
            const row = new Adw.ActionRow({title, subtitle: uri, activatable: true});
            row.add_suffix(new Gtk.Image({icon_name: 'adw-external-link-symbolic'}));
            row.connect('activated', () => new Gtk.UriLauncher({uri}).launch(this.window, null, null));
            group.add(row);
        }
        return group;
    }

    _compatible() {
        const group = new Adw.PreferencesGroup({title: 'Kompatible Extensions'});
        group.add(new Adw.ActionRow({title: 'Grid Workspace Mover', subtitle: 'Verschiebt Arbeitsflächen durch Ziehen, auch im Launch Deck. Sie ist optional.'}));
        return group;
    }
}
