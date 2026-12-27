// Profile zum Speichern und Laden, einmal für die Gruppen und einmal für die Farben.
// Vorlagen sind fest, eigene Profile liegen als JSON in den Einstellungen und merken sich jede Änderung sofort.
import * as Groups from './groups.js';
import {_} from './i18n.js';
import {COLORS, colors} from './style.js';

export const STANDARD = 'Standard';
const EMPTY = 'Leer';

/** Anzeigename; gespeichert bleiben die Vorlagen unter ihrer festen Kennung. */
const TITLES = new Map([[STANDARD, _('Default')], [EMPTY, _('Empty')]]);
export const profileTitle = name => TITLES.get(name) ?? name;

class Profiles {
    /**
     * list, current: Schlüssel für die eigenen Profile und den Namen des geladenen.
     * field: Feld mit dem Inhalt eines Profils. templates: feste Vorlagen.
     * read, write: aktuellen Stand holen und setzen. same: entspricht der Stand dieser Vorlage?
     */
    constructor(options) {
        Object.assign(this, options);
    }

    _own(settings) {
        try {
            const stored = JSON.parse(settings.get_string(this.list));
            return stored.filter(profile => typeof profile?.name === 'string' && typeof profile[this.field] === 'object' && profile[this.field] && !this.templates.has(profile.name));
        } catch {
            console.warn('Launch Deck: Die eigenen Profile sind unlesbar.');
            return [];
        }
    }

    _store(settings, profiles) {
        settings.set_string(this.list, JSON.stringify(profiles));
    }

    isTemplate(name) {
        return this.templates.has(name);
    }

    names(settings) {
        return [...this.templates.keys(), ...this._own(settings).map(({name}) => name)];
    }

    isTaken(settings, name) {
        return this.names(settings).flatMap(other => [other, profileTitle(other)]).some(other => other.toLowerCase() === name.toLowerCase());
    }

    active(settings) {
        const name = settings.get_string(this.current);
        return this.names(settings).includes(name) ? name : STANDARD;
    }

    /** Weicht der Stand von der geladenen Vorlage ab? Eigene Profile speichern sofort mit. */
    changed(settings) {
        const name = this.active(settings);
        return this.isTemplate(name) && !this.same(settings, this.templates.get(name));
    }

    load(settings, name) {
        const content = this.isTemplate(name) ? this.templates.get(name) : this._own(settings).find(profile => profile.name === name)[this.field];
        settings.set_string(this.current, name);
        this.write(settings, content);
    }

    /** Legt ein Profil mit dem aktuellen Stand an und macht es zum geladenen. */
    create(settings, name) {
        this._store(settings, [...this._own(settings), {name, [this.field]: this.read(settings)}]);
        settings.set_string(this.current, name);
    }

    /** Schreibt den aktuellen Stand in das geladene eigene Profil. */
    keep(settings) {
        const profiles = this._own(settings);
        const profile = profiles.find(({name}) => name === this.active(settings));
        if (!profile)
            return;
        profile[this.field] = this.read(settings);
        this._store(settings, profiles);
    }

    remove(settings, name) {
        this._store(settings, this._own(settings).filter(profile => profile.name !== name));
    }
}

export const groupProfiles = new Profiles({
    list: 'profiles', current: 'profile', field: 'groups',
    // null: Vorschlag nach Programmart, auch für später installierte Programme
    templates: new Map([[STANDARD, null], [EMPTY, []]]),
    read: settings => Groups.load(settings),
    write: (settings, groups) => settings.set_string('groups', groups ? JSON.stringify(groups) : ''),
    same: (settings, groups) => settings.get_string('groups') === (groups ? JSON.stringify(groups) : ''),
});

const colorNames = Object.keys(COLORS);
export const colorProfiles = new Profiles({
    list: 'color-profiles', current: 'color-profile', field: 'colors',
    templates: new Map([[STANDARD, null]]), // null: die Standardfarben
    read: colors,
    write: (settings, values) => colorNames.forEach(name => values?.[name] ? settings.set_string(`color-${name}`, values[name]) : settings.reset(`color-${name}`)),
    same: settings => colorNames.every(name => settings.get_string(`color-${name}`) === settings.get_default_value(`color-${name}`).unpack()),
});
