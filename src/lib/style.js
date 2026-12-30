// Farben und Stylesheet des Launch Decks. Läuft in der Shell und im Einstellungsfenster.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {_} from './i18n.js';

/** Größte Krümmung: Programme und Arbeitsflächen füllen je einen Halbkreis. */
export const CURVE_MAX = 200;

export const COLORS = {
    background: _('Background'), surface: _('Tiles and surfaces'), border: _('Border'), accent: _('Accent and line'),
    dots: _('Dots on the line'), note: _('Fixed workspace notice'), text: _('Text'), muted: _('Muted text'),
};

/** Feste Hintergrundfarben für Ordner. */
export const FOLDER_COLORS = [
    [_('Red'), '#7f2d33'], [_('Orange'), '#8a4b1f'], [_('Yellow'), '#7a6418'], [_('Green'), '#2f6b3f'], [_('Teal'), '#1f6b6b'],
    [_('Blue'), '#23508c'], [_('Purple'), '#5a3d8f'], [_('Pink'), '#8a3566'], [_('Brown'), '#5c4433'], [_('Gray'), '#4a5561'],
];

/** Farbton 0 bis 360, Sättigung und Helligkeit 0 bis 1. */
export function fromHsl([hue, saturation, light]) {
    const channel = n => {
        const k = (n + hue / 30) % 12;
        return Math.round(255 * (light - saturation * Math.min(light, 1 - light) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0');
    };
    return `#${channel(0)}${channel(8)}${channel(4)}`;
}

export function toHsl(hex) {
    const [r, g, b] = rgb(hex).map(c => c / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), range = max - min, light = (max + min) / 2;
    if (!range)
        return [0, 0, light];
    const hue = max === r ? (g - b) / range + 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4;
    return [hue * 60 % 360, range / (1 - Math.abs(2 * light - 1)), light];
}

/** Ist auf diesem Hintergrund die dunkle Farbe besser lesbar als die Textfarbe? */
export const needsDarkText = (c, fill) => contrast(c.background, fill) > contrast(c.text, fill);

/** Bild einer gefüllten Kachel; es liegt genau innerhalb des Kachelrahmens. */
export function fillFile(hex) {
    const file = cacheDir().get_child(`fuellung-${hex.slice(1)}.svg`);
    if (!file.query_exists(null)) {
        GLib.mkdir_with_parents(cacheDir().get_path(), 0o700);
        GLib.file_set_contents(file.get_path(), `<svg xmlns="http://www.w3.org/2000/svg" width="52" height="52"><rect x="3.8" y="3.8" width="44.4" height="44.4" rx="7.2" fill="${hex}"/></svg>`);
    }
    return file.get_path();
}

/** Die eingestellten Farben; Unlesbares wird durch den Standard ersetzt. */
export function colors(settings) {
    return Object.fromEntries(Object.keys(COLORS).map(name => {
        const key = `color-${name}`;
        const value = settings.get_string(key);
        return [name, /^#[0-9a-f]{6}$/i.test(value) ? value : settings.get_default_value(key).unpack()];
    }));
}

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, share) => `#${rgb(a).map((c, i) => Math.round(c + (rgb(b)[i] - c) * share).toString(16).padStart(2, '0')).join('')}`;

function luminance(hex) {
    const [r, g, b] = rgb(hex).map(c => c / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
    const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
    return (light + 0.05) / (dark + 0.05);
}

/** Schwächster Kontrast der Paare, die wirklich als Text vorkommen. */
export function weakestContrast(c) {
    return [[_('Text on tiles'), c.text, c.surface], [_('Text on the background'), c.text, c.background],
        [_('Muted text on surfaces'), c.muted, c.surface], [_('Muted text on the background'), c.muted, c.background], [_('Text on the accent color'), c.background, c.accent]]
        .map(([label, a, b]) => ({label, value: contrast(a, b)})).sort((a, b) => a.value - b.value)[0];
}

const css = (c, file) => `
.ld-root { font-size: 11pt; color: ${c.text}; }
.ld-dim { color: ${c.muted}; }
.ld-back { background-gradient-direction: vertical; background-gradient-start: ${c.background}; background-gradient-end: ${mix(c.surface, c.accent, 0.09)}; }
.ld-tile { border-image: url("${file('tile.svg')}") 16; padding: 4px; }
.ld-tile.ld-open { border-image: url("${file('tile-sub.svg')}") 16; }
.ld-mini { border-image: url("${file('tile.svg')}") 16; }
.ld-tile:selected { border-image: url("${file('tile-on.svg')}") 16; }
.ld-tile:checked { border-image: url("${file('tile-pick.svg')}") 16; }
.ld-name { font-size: 10pt; text-align: center; padding: 1px 4px; }
.ld-tile.ld-bright .ld-name { color: ${c.background}; }
.ld-tile:selected .ld-name { -ld-fill: ${c.accent}; color: ${c.background}; font-weight: bold; }
.ld-badge { -ld-fill: ${c.border}; color: ${c.text}; font-size: 9.5pt; font-weight: bold; padding: 0 7px; }
.ld-tile:selected .ld-badge { -ld-fill: ${c.accent}; color: ${c.background}; }
.ld-group { font-size: 15pt; font-weight: bold; padding: 1px 9px 1px 13px; -ld-bar: ${c.accent}; -ld-fill: ${c.surface}; }
.ld-empty { border-image: url("${file('tile.svg')}") 16; color: ${c.muted}; font-size: 10.5pt; }
.ld-folder-gear { color: ${c.muted}; }
.ld-folder-gear:hover { color: ${c.accent}; }
.ld-gear { color: ${c.muted}; padding: 5px; border-radius: 5px; }
.ld-gear:hover { color: ${c.text}; background-color: ${c.border}; }
.ld-swatches { spacing: 6px; padding: 2px 10px 4px 10px; }
.ld-swatch { width: 24px; height: 24px; border: 2px solid ${c.border}; border-radius: 5px; color: ${c.text}; }
.ld-swatch:hover { border-color: ${c.text}; }
.ld-swatch:checked { border-color: ${c.accent}; }
.ld-frame { border-image: url("${file('frame.svg')}") 16; }
.ld-frame:selected { border-image: url("${file('frame-on.svg')}") 16; }
.ld-plate-name { font-size: 11pt; font-weight: bold; padding: 1px 10px; -ld-fill: ${c.surface}; color: ${c.muted}; }
.ld-plate-name:checked { color: ${c.text}; }
.ld-plate-name:selected { -ld-fill: ${c.accent}; color: ${c.background}; }
.ld-flash { border-image: url("${file('flash.svg')}") 16; }
.ld-note-line { background-color: ${c.note}; }
.ld-note { background-color: ${c.background}; color: ${c.text}; border: 1px solid ${c.note}; font-size: 10pt; padding: 0 8px; }
.ld-beam { background-color: ${c.accent}; }
.ld-dot { background-color: ${c.dots}; border-radius: 3px; }
.ld-say { background-color: ${c.background}; border: 1px solid ${c.border}; font-size: 13pt; }
.ld-say StEntry, .ld-say StEntry:hover, .ld-say StEntry:focus { width: 170px; height: 34px; border: none; border-right: 1px solid ${c.border}; border-radius: 0; background-color: ${c.background}; color: ${c.text}; box-shadow: none; padding: 4px 12px; font-size: 12pt; }
.ld-say StEntry StLabel.hint-text { color: ${c.muted}; }
.ld-message { min-width: 380px; spacing: 10px; padding: 0 16px; }
.ld-app { font-weight: bold; }
.ld-target { background-color: ${c.accent}; color: ${c.background}; font-weight: bold; padding: 1px 10px; }
.ld-go { background-color: ${c.accent}; color: ${c.background}; font-weight: bold; padding: 3px 14px; margin-right: 14px; }
.ld-go:hover { background-color: ${mix(c.accent, c.text, 0.25)}; }
.ld-hint { border-left: 1px solid ${c.border}; color: ${c.muted}; font-size: 10.5pt; padding: 0 14px; }
.ld-ruler { spacing: 5px; }
.ld-ruler-item { border-top: 4px solid ${c.border}; color: ${c.muted}; font-size: 10.5pt; padding: 7px 2px 6px 2px; }
.ld-ruler-item:hover { color: ${c.text}; border-color: ${c.muted}; }
.ld-ruler-item:checked { color: ${c.text}; border-color: ${c.accent}; font-weight: bold; }
.ld-rename, .ld-rename:hover, .ld-rename:focus { background-color: ${c.background}; color: ${c.text}; border: 2px solid ${c.accent}; border-radius: 0; box-shadow: none; font-size: 11pt; padding: 4px 10px; selection-background-color: ${c.accent}; selected-color: ${c.background}; }
.ld-foot { color: ${c.muted}; font-size: 10.5pt; spacing: 12px; }
.ld-switch { border: 1px solid ${c.border}; background-color: ${c.background}; padding: 2px; }
.ld-switch-item { color: ${c.muted}; padding: 2px 12px; }
.ld-switch-item:hover { color: ${c.text}; }
.ld-switch-item:checked { background-color: ${c.accent}; color: ${c.background}; font-weight: bold; }
.ld-menu { background-color: ${c.background}; border: 1px solid ${c.accent}; padding: 6px; min-width: 230px; }
.ld-menu-title { color: ${c.muted}; font-size: 10pt; padding: 4px 10px 8px 10px; }
.ld-menu-item { color: ${c.text}; font-size: 11pt; padding: 6px 10px; }
.ld-menu-item:hover { background-color: ${c.accent}; color: ${c.background}; }
.ld-menu-item:insensitive { color: ${c.muted}; }
.ld-menu-note { color: ${c.muted}; font-size: 9pt; padding: 0 10px 5px 10px; }
.ld-toggle { background-color: ${c.border}; border-radius: 10px; }
.ld-toggle-knob { background-color: ${c.text}; border-radius: 7px; }
StButton:checked .ld-toggle { background-color: ${c.accent}; }
StButton:hover .ld-foot { color: ${c.text}; }
.ld-foot .slider, .ld-menu .slider { width: 190px; height: 20px; -barlevel-height: 4px; -barlevel-active-background-color: ${c.accent}; -barlevel-background-color: ${c.border}; -slider-handle-border-width: 0; color: ${c.text}; }
.ld-slot { background-color: ${c.accent}; }
.ld-join { border: 3px solid ${c.accent}; border-radius: 10px; }
.ld-panel { background-color: ${c.background}; border: 2px solid ${c.accent}; border-radius: 10px; }
.ld-panel-title { color: ${c.text}; font-size: 15pt; font-weight: bold; }
.ld-ghost { background-color: ${c.surface}; border: 2px solid ${c.accent}; padding: 10px; }
`;

// Nicht „launch-deck“: Diesen Ordner leert Launch Deck bis 0.4 beim Abschalten.
const cacheDir = () => Gio.File.new_for_path(GLib.build_filenamev([GLib.get_user_cache_dir(), 'launch-deck@b7ackm0nst4']));

export function clear() {
    try {
        for (const info of cacheDir().enumerate_children('standard::name', Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null)) {
            const old = cacheDir().get_child(info.get_name());
            if (!/^\d+$/.test(info.get_name()))
                continue; // Füllungen und Kopien eigener Animationen
            for (const child of old.enumerate_children('standard::name', Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null))
                old.get_child(child.get_name()).delete(null);
            old.delete(null);
        }
    } catch { /* noch nichts geschrieben */ }
}

/** Schreibt Stylesheet und Kachelbilder und gibt die CSS-Datei zurück. */
export function write(settings) {
    const c = colors(settings);
    clear();
    // Neuer Ordner je Aufruf, weil St Bilder nach Pfad zwischenspeichert
    const dir = cacheDir().get_child(`${GLib.get_monotonic_time()}`);
    GLib.mkdir_with_parents(dir.get_path(), 0o700);
    const file = name => dir.get_child(name).get_path();
    // Durchsichtiger Rand, damit die Kanten auch gekippt glatt aussehen
    const tile = (fill, line, width) => `<svg xmlns="http://www.w3.org/2000/svg" width="52" height="52"><rect x="3" y="3" width="46" height="46" rx="8" fill="${fill}" stroke="${line}" stroke-width="${width}"/></svg>`;
    GLib.file_set_contents(file('tile.svg'), tile(mix(c.background, c.surface, 0.55), c.border, 1.2));
    GLib.file_set_contents(file('tile-sub.svg'), tile(mix(c.background, c.accent, 0.22), c.accent, 1.4));
    GLib.file_set_contents(file('tile-on.svg'), tile(c.surface, c.accent, 2.4));
    GLib.file_set_contents(file('tile-pick.svg'), tile(mix(c.surface, c.accent, 0.3), c.accent, 2.4));
    // Die Linie liegt mittig auf der Kante der Fläche, 8 Pixel vom Bildrand (RIM in deck.js)
    const frame = (line, width) => `<svg xmlns="http://www.w3.org/2000/svg" width="52" height="52"><rect x="8" y="8" width="36" height="36" fill="none" stroke="${line}" stroke-width="${width}"/></svg>`;
    GLib.file_set_contents(file('frame.svg'), frame(c.border, 3));
    GLib.file_set_contents(file('frame-on.svg'), frame(c.accent, 4));
    GLib.file_set_contents(file('flash.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="52" height="52"><rect x="8" y="8" width="36" height="36" fill="${c.note}" fill-opacity="0.35" stroke="${c.note}" stroke-width="5"/></svg>`);
    GLib.file_set_contents(file('deck.css'), css(c, file));
    return dir.get_child('deck.css');
}
