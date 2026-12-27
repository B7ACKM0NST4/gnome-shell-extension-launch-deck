// Einstellungsseite, die nur zeigt, welche Extensions mit dem Launch Deck zusammenarbeiten.
import Adw from 'gi://Adw';
import {_} from './i18n.js';

/** Liste der kompatiblen Extensions, auch für die Info-Seite. */
export function companions(description = '') {
    const group = new Adw.PreferencesGroup({title: _('Compatible extensions'), description});
    group.add(new Adw.ActionRow({title: 'Grid Workspace Mover', subtitle: _('Moves workspaces by dragging, also in Launch Deck. It is optional.')}));
    group.add(new Adw.ActionRow({title: 'Auto Move Windows', subtitle: _('Assigns fixed workspaces to apps. Launch Deck opens them there and shows it. It is optional.')}));
    return group;
}

export class CompanionsPage {
    constructor() {
        this.page = new Adw.PreferencesPage({title: _('Extensions'), icon_name: 'application-x-addon-symbolic'});
        this.page.add(companions(_('These extensions add to Launch Deck. They are installed separately.')));
    }
}
