// Launch Deck: Startmenü auf der Windows-Taste, ohne Eingriff in Theme oder Taskleiste.
import GLib from 'gi://GLib';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import {ExtensionState} from 'resource:///org/gnome/shell/misc/extensionUtils.js';

import {Deck} from './lib/deck.js';
import {_} from './lib/i18n.js';
import * as Style from './lib/style.js';

const NEXUS = 'nexus-hud@';
const OWN = 'launch-deck@';
const RUNNING = [ExtensionState.ACTIVATING, ExtensionState.ACTIVE, ExtensionState.DEACTIVATING];

let settings = null;

export default class LaunchDeckExtension extends Extension {
    enable() {
        // Nach dem Entsperren läuft derselbe Code weiter, auch wenn inzwischen eine neue Fassung installiert ist.
        // Er behält darum die Einstellungen, mit denen er geladen wurde; neue Schlüssel passen erst zum neuen Code.
        this.settings = settings ??= this.getSettings();
        this._loadStyle();
        this.colorSignals = Object.keys(Style.COLORS).map(name => this.settings.connect(`changed::color-${name}`, () => this._styleSoon()));
        this.nexusSignal = Main.extensionManager.connect('extension-state-changed', (manager, extension) => {
            if (extension.uuid.startsWith(NEXUS) || this._isOld(extension))
                this._sync();
        });
        this._sync();
    }

    disable() {
        Main.extensionManager.disconnect(this.nexusSignal);
        this.colorSignals.forEach(id => this.settings.disconnect(id));
        if (this.styleTimer)
            GLib.source_remove(this.styleTimer);
        if (this.oldTimer)
            GLib.source_remove(this.oldTimer);
        this.styleTimer = this.oldTimer = 0;
        this.deck?.destroy();
        this.deck = null;
        this._theme().unload_stylesheet(this.style);
        Style.clear();
        this.style = this.settings = this.colorSignals = null;
        this.warned = false;
    }

    /** Bis 0.4 hatte Launch Deck eine andere Kennung. Für GNOME sind das zwei Extensions, die beide laufen können. */
    _isOld(extension) {
        return extension.uuid.startsWith(OWN) && extension.uuid !== this.uuid;
    }

    _extensions() {
        return Main.extensionManager.getUuids().map(uuid => Main.extensionManager.lookup(uuid));
    }

    /** Schaltet die alte Fassung ab. Verzögert, weil GNOME beim Ein- und Ausschalten nicht unterbrochen werden darf. */
    _stopOld(uuid) {
        this.oldTimer ||= GLib.timeout_add(GLib.PRIORITY_DEFAULT, 200, () => {
            this.oldTimer = 0;
            Main.extensionManager.disableExtension(uuid);
            return GLib.SOURCE_REMOVE;
        });
    }

    /** NexusHUD bringt dasselbe Startmenü mit. Nur eines von beiden darf die Windows-Taste haben. */
    _sync() {
        const old = this._extensions().find(extension => this._isOld(extension) && RUNNING.includes(extension.state));
        if (old) {
            this.deck?.destroy();
            this.deck = null;
            // Erst wenn sie ganz abgemeldet ist, ist die Windows-Taste frei. Der nächste Zustand ruft wieder hierher.
            if (old.state === ExtensionState.ACTIVE)
                this._stopOld(old.uuid);
            return;
        }
        const taken = this._extensions().some(extension => extension.uuid.startsWith(NEXUS) && extension.stateObj?.leitstand);
        if (taken) {
            this.deck?.destroy();
            this.deck = null;
            if (!this.warned)
                Main.notify(_('Launch Deck paused'), _('NexusHUD is using the Windows key for its own start menu. Turn it off there and log in again.'));
            this.warned = true;
        } else {
            this.deck ??= new Deck(this.settings);
        }
    }

    _theme() {
        return St.ThemeContext.get_for_stage(global.stage).get_theme();
    }

    _loadStyle() {
        const old = this.style;
        this.style = Style.write(this.settings);
        this._theme().load_stylesheet(this.style);
        if (old)
            this._theme().unload_stylesheet(old);
        this.deck?.slider.queue_repaint(); // zeichnet sich bei neuen Farben nicht von selbst neu
    }

    /** Kurz sammeln, falls mehrere Farben auf einmal wechseln. */
    _styleSoon() {
        if (this.styleTimer)
            GLib.source_remove(this.styleTimer);
        this.styleTimer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 100, () => {
            this.styleTimer = 0;
            this._loadStyle();
            return GLib.SOURCE_REMOVE;
        });
    }
}
