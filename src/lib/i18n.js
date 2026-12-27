// Übersetzungen. Läuft in der Shell und im Einstellungsfenster. Die Texte im Code sind englisch, alles andere liegt in po/.
import Gettext from 'gettext';
import Gio from 'gi://Gio';

const DOMAIN = 'launch-deck';
Gettext.bindtextdomain(DOMAIN, Gio.File.new_for_uri(import.meta.url).resolve_relative_path('../../locale').get_path());

export const _ = text => Gettext.dgettext(DOMAIN, text);

/** Einzahl oder Mehrzahl; {count} wird gleich eingesetzt. */
export const n_ = (one, many, count) => fill(Gettext.dngettext(DOMAIN, one, many, count), {count});

/** Setzt Werte für {name} ein. So kann jede Sprache ihre eigene Reihenfolge haben. */
export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (found, name) => values[name] ?? found);
