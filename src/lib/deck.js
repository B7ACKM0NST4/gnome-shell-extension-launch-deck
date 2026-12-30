// Launch Deck: ersetzt die Übersicht hinter der Windows-Taste. Oben stehen die Arbeitsflächen im Bogen,
// unten liegen die Programme auf einem drehbaren Halbrund, eine Leitung zeigt vom Programm auf das Ziel.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Graphene from 'gi://Graphene';
import Meta from 'gi://Meta';
import Pango from 'gi://Pango';
import PangoCairo from 'gi://PangoCairo';
import Shell from 'gi://Shell';
import St from 'gi://St';
import * as Background from 'resource:///org/gnome/shell/ui/background.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Overview} from 'resource:///org/gnome/shell/ui/overview.js';
import {ControlsState} from 'resource:///org/gnome/shell/ui/overviewControls.js';
import {Slider} from 'resource:///org/gnome/shell/ui/slider.js';

import * as Groups from './groups.js';
import {_, fill, n_} from './i18n.js';
import {Numbers} from './numbers.js';
import {groupProfiles} from './profiles.js';
import {Animations} from './animations.js';
import {Player} from './player.js';
import * as Style from './style.js';

const {EASE_OUT_CUBIC, EASE_IN_OUT_QUAD} = Clutter.AnimationMode;
const {EVENT_STOP, EVENT_PROPAGATE} = Clutter;
const SPEED = {aus: 0, schnell: 0.6, normal: 1, langsam: 1.8};
const SIZE = {klein: 0.8, mittel: 1, gross: 1.06};
const ROWS = 4;
const PERSPECTIVE = 1300; // Abstand des Auges in Pixeln
const RIM = 8; // durchsichtiger Rand um den Rahmen einer Fläche, wie in style.js
const SOFT = 3; // durchsichtiger Rand um gezeichnete Schrift und ihren Kasten
const AUTO_MOVE = 'auto-move-windows@gnome-shell-extensions.gcampax.github.com';
const NOTE_ROW = 24; // Zeilenhöhe der Hinweise unter den Flächen
const WAYLAND = Meta.is_wayland_compositor?.() ?? true; // neuere GNOME-Versionen kennen nur noch Wayland
// So breit sind die Streifen am Rand einer Kachel, in denen Loslassen sortiert, seitlich und oben und unten; dazwischen entsteht ein Unterordner
const JOIN = 0.25;
const JOIN_ROW = 0.2;
const PULSE = 0.6; // Umläufe je Sekunde bei 100 %

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const lerp = (a, b, share) => a + (b - a) * share;
/** Kürzester Weg auf einem Ring dieser Länge; Länge 0: kein Ring. */
const around = (way, length) => length ? way - Math.round(way / length) * length : way;
const rad = degrees => degrees * Math.PI / 180;

function label(text = '', style = '', params = {}) {
    const actor = new St.Label({text, style_class: style, y_align: Clutter.ActorAlign.CENTER, ...params});
    actor.clutter_text.ellipsize = Pango.EllipsizeMode.END;
    return actor;
}

/** Kasten, der seine Kinder untereinander legt. St.BoxLayout kennt „vertical“ ab GNOME 51 nicht mehr und „orientation“ vor GNOME 48 noch nicht, sein Layout kennt beides überall. */
function column(params) {
    const box = new St.BoxLayout(params);
    box.layout_manager.orientation = Clutter.Orientation.VERTICAL;
    return box;
}

// Trennstellen für lange Programmnamen; Pango kennt kein deutsches Wörterbuch
const hyphenate = text => text.replace(/(Taschen|Schnell|System|Aktuali|sierungs|Maschinen|Netzwerk|Festplatten|belegungs|Dokumenten|Energie|Kinder|Start|Ton|Programm|Musik|Daten|Archiv|Bild|Erweite|Einstel|Verschlüs|Konfigu|konfigu|Aktualisie)(?=\p{Ll}{4})/gu, '$1\u00ad');

/** Suchbegriffe und Art des Programms aus seiner .desktop-Datei, auch die einzelnen Wörter daraus. */
function searchWords(app) {
    const info = app.get_app_info();
    const terms = [...info?.get_keywords() ?? [], info?.get_generic_name() ?? ''].map(term => term.trim().toLowerCase());
    return [...new Set(terms.flatMap(term => [term, ...term.split(/\s+/)]))].filter(Boolean);
}

/**
 * Text als Bild. St zeichnet Buchstaben ohne Glättung, sobald ein Körper gekippt ist.
 * Darum wird hier doppelt so groß gezeichnet und beim Anzeigen verkleinert.
 * Auch der Kasten dahinter (-ld-fill, links -ld-bar) gehört ins Bild: Eine CSS-Farbe endet an der
 * Schnittkante des Körpers, die gekippt immer zackig ist. Der durchsichtige Rand SOFT hält sie davon fern.
 */
// Eigener Name: Unter dem automatischen stößt sie mit Launch Deck bis 0.4 zusammen, falls das noch installiert ist.
const Schrift = GObject.registerClass({GTypeName: 'LaunchDeckB7Schrift'}, class LaunchDeckSchrift extends St.Widget {
    _init(text, styleClass, {width = 0, lines = 1, ...params} = {}) {
        super._init({style_class: styleClass, layout_manager: new Clutter.FixedLayout(), ...params});
        Object.assign(this, {_text: text, _width: width, _lines: lines, _area: new St.DrawingArea({scale_x: 0.5, scale_y: 0.5})});
        this.add_child(this._area);
        this._area.connect('repaint', () => this._draw());
        this.connect('style-changed', () => this._fit());
    }

    set text(text) {
        if (text === this._text)
            return;
        this._text = text;
        this._fit();
    }

    _prepare(layout) {
        const font = this.get_theme_node().get_font().copy();
        font.set_absolute_size(font.get_size() * 2); // St rechnet in Pixeln
        layout.set_font_description(font);
        layout.set_text(this._text, -1);
        layout.set_alignment(this._width ? Pango.Alignment.CENTER : Pango.Alignment.LEFT);
        layout.set_wrap(Pango.WrapMode.WORD_CHAR);
        layout.set_ellipsize(Pango.EllipsizeMode.END);
        layout.set_height(-this._lines);
        layout.set_width(this._width ? this._width * 2 * Pango.SCALE : -1);
        return layout;
    }

    _fit() {
        if (!this.get_stage())
            return;
        const [width, height] = this._prepare(this.create_pango_layout(this._text)).get_pixel_size();
        const node = this.get_theme_node();
        const w = (this._width || Math.ceil(width / 2) + 1) + node.get_horizontal_padding(), h = Math.ceil(height / 2) + node.get_vertical_padding();
        this.set_size(w, h);
        this._area.set_size(2 * (w + 2 * SOFT), 2 * (h + 2 * SOFT));
        this._area.set_position(-SOFT, -SOFT);
        this._area.queue_repaint();
    }

    _draw() {
        const cr = this._area.get_context();
        const node = this.get_theme_node();
        const paint = ({red, green, blue, alpha}) => cr.setSourceRGBA(red / 255, green / 255, blue / 255, alpha / 255);
        for (const [name, width] of [['-ld-fill', this.width], ['-ld-bar', 4]]) {
            const [found, color] = node.lookup_color(name, false);
            if (!found)
                continue;
            paint(color);
            cr.rectangle(2 * SOFT, 2 * SOFT, 2 * width, 2 * this.height);
            cr.fill();
        }
        paint(node.get_foreground_color());
        cr.moveTo(2 * (SOFT + node.get_padding(St.Side.LEFT)), 2 * (SOFT + node.get_padding(St.Side.TOP)));
        PangoCairo.show_layout(cr, this._prepare(PangoCairo.create_layout(cr)));
        cr.$dispose();
    }
});

export class Deck {
    constructor(settings) {
        this.settings = settings;
        this.signals = [];
        this.orders = []; // laufende Starts, deren Fenster noch zugeteilt werden
        this.assigned = new Set();
        this.moving = new Map(); // Wayland-Fenster, die nach ihrem ersten Bild umziehen, mit ihrer Zielfläche
        this.tiles = [];
        this.groups = [];
        this.plates = [];
        this.unfolded = null; // Kachel des offenen Unterordners
        this.panel = null; // Feld über dem Launch Deck, in dem er auf Wunsch aufgeht
        this.notes = []; // Hinweise auf Vorgabe-Arbeitsflächen
        this.picked = new Set(); // mit Strg oder Umschalt ausgewählte Kacheln
        this.anchor = null; // hier beginnt eine Reihe mit Umschalt
        this.dirty = true;
        this.opened = false;

        // Die Shell verbindet die Windows-Taste fest mit ihrer Übersicht. Solange es das Launch Deck gibt, ruht diese Verbindung.
        this.shellHandler = GObject.signal_handler_find(global.display, {signalId: 'overlay-key'});
        if (this.shellHandler)
            GObject.signal_handler_block(global.display, this.shellHandler);
        this._listen(global.display, 'overlay-key', () => this._overlayKey());
        // Der Knopf mit den neun Punkten in der Taskleiste und Super+A verlangen die Programmansicht der Shell.
        this.showInstead = (state, ...rest) => {
            // Die aktive Ecke des Bildschirms würde sonst die Übersicht hinter das offene Launch Deck legen.
            if (this.opened) {
                this._resetAppsButton();
                return;
            }
            if (state !== ControlsState.APP_GRID || Main.overview.visible) {
                Overview.prototype.show.call(Main.overview, state, ...rest);
                return;
            }
            this.open();
            this._resetAppsButton();
        };
        Main.overview.show = this.showInstead;
        this._listen(global.display, 'window-created', (_, window) => this._windowCreated(window));
        this._listen(global.display, 'notify::focus-window', () => this._windowRaised(global.display.focus_window));
        for (const name of ['window-demands-attention', 'window-marked-urgent'])
            this._listen(global.display, name, (_, window) => this._windowRaised(window));

        // Ist das Launch Deck gerade offen, bleibt es so stehen und baut sich nach dem Schließen neu auf.
        const stale = () => {
            this.dirty = true;
            this._prepareSoon();
        };
        this._listen(Shell.AppSystem.get_default(), 'installed-changed', stale);
        this._listen(global.settings, 'changed::favorite-apps', stale);
        this._listen(Main.layoutManager, 'monitors-changed', () => {
            this.close(null);
            stale();
        });
        for (const key of ['groups', 'size', 'sync-favorites', 'color-background', 'color-text', 'color-accent'])
            this._listen(settings, `changed::${key}`, stale);
        this.animations = new Animations(settings);
        this._loadAnimations();
        this.numbers = new Numbers(settings);
        const renumber = () => {
            this.numbers.sync();
            if (this.opened) {
                this._fillPlates();
                this._mark();
            }
        };
        this._listen(settings, 'changed::keep-numbers', renumber);
        this._listen(settings, 'changed::workspace-numbers', renumber);
        // Auch bei geschlossenem Launch Deck, etwa wenn die Flächen in der Übersicht verschoben werden
        this._listen(global.workspace_manager, 'workspaces-reordered', () => this.numbers.sync());
        this._listen(global.workspace_manager, 'notify::n-workspaces', () => this.numbers.sync());
        this._listen(settings, 'changed::loop', () => this.opened && this._settle());
        this._listen(settings, 'changed::after-launch', () => this._syncMode());
        this._listen(settings, 'changed::curve', () => this._curveChanged());
        this._listen(settings, 'changed::show-line', () => this._wake());
        this._listen(settings, 'changed::line-path', () => this._layerBeam());
        this._listen(settings, 'changed::show-search', () => this._syncSay());
        this._listen(settings, 'changed::show-controls', () => this._syncControls());
        this._listen(settings, 'changed::side-fade', () => this._sideFadeChanged());
        this._listen(settings, 'changed::dash-visibility', () => {
            if (this.opened)
                this._pose();
        });
        this._listen(settings, 'changed::line', () => {
            if (!this.opened)
                return; // beim Öffnen wird ohnehin neu gemessen
            this._measure();
            this._place();
            this._wake();
        });
        this._listen(settings, 'changed::pulse-dots', () => this._buildDots());

        this._buildFrame();
        this._prepareSoon();
    }

    destroy() {
        this.dirty = false;
        this._moveWaiting();
        this._dropRenameTimer();
        this._dropHold();
        this._finishClose();
        for (const timer of [this.prepareTimer, this.refillTimer, this.orderTimer, this.resetIdle]) {
            if (timer)
                GLib.source_remove(timer);
        }
        this.prepareTimer = this.refillTimer = this.orderTimer = this.resetIdle = 0;
        this.orders.forEach(order => this._dropOrder(order));
        this.assigned.clear();
        this.signals.forEach(([object, id]) => object.disconnect(id));
        this.signals = [];
        if (this.shellHandler)
            GObject.signal_handler_unblock(global.display, this.shellHandler);
        this.shellHandler = 0;
        if (Main.overview.show === this.showInstead)
            delete Main.overview.show; // die Methode der Klasse gilt wieder
        this.clock.stop();
        this.actor.destroy();
        this.settings = null;
    }

    _listen(object, name, handler) {
        this.signals.push([object, object.connect(name, handler)]);
    }

    _ms(duration) {
        return St.Settings.get().enable_animations ? Math.round(duration * SPEED[this.settings.get_string('animation')]) : 0;
    }

    // ---------- Aufbau ----------
    _buildFrame() {
        this.actor = new St.Widget({name: 'launch-deck', style_class: 'ld-root', reactive: true, visible: false, clip_to_allocation: true});
        this.back = new St.Widget({style_class: 'ld-back'});
        this.hall = new Clutter.Actor();
        this.ring = new Clutter.Actor({rotation_angle_x: 13});
        this.arc = new Clutter.Actor();
        this.beam = Array.from({length: 3}, () => new St.Widget({style_class: 'ld-beam', visible: false}));
        this.dots = new Clutter.Actor({visible: false});
        this.trail = new St.DrawingArea({visible: false});
        this.trail.connect('repaint', area => this._paintTrail(area));
        this.pulse = 0;
        this._buildDots();

        this.entry = new St.Entry({hint_text: _('Search'), can_focus: true, y_align: Clutter.ActorAlign.CENTER, accessible_name: _('Search apps')});
        // Kein Strich im Suchfeld; St schaltet ihn bei jedem Fokus wieder ein. Tippen sucht trotzdem sofort.
        const text = this.entry.clutter_text;
        text.connect('notify::cursor-visible', () => text.cursor_visible && text.set_cursor_visible(false));
        text.cursor_visible = false;
        this.appLabel = label('', 'ld-app');
        this.verbLabel = label('', 'ld-dim');
        this.targetLabel = label('', 'ld-target');
        const message = new St.BoxLayout({style_class: 'ld-message'});
        [this.appLabel, this.verbLabel, this.targetLabel].forEach(child => message.add_child(child));
        this.hint = label('', 'ld-hint', {y_expand: true});
        this.say = new St.BoxLayout({style_class: 'ld-say', reactive: true, x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER});
        this.go = new St.Button({label: _('Open'), style_class: 'ld-go', can_focus: false, visible: false, y_align: Clutter.ActorAlign.CENTER});
        this.go.connect('clicked', () => this._launchPicked(this._stays(0)));
        [this.entry, message, this.go, this.hint].forEach(child => this.say.add_child(child));
        this.sayRow = new St.Bin({child: this.say, x_expand: true});
        this.eye = new St.Button({style_class: 'ld-gear', child: new St.Icon({icon_size: 20}), can_focus: false, width: 36, height: 36});
        this.eye.connect('clicked', () => this.settings.set_boolean('show-search', !this.settings.get_boolean('show-search')));

        this.ruler = new St.Widget({style_class: 'ld-ruler', reactive: true, layout_manager: new Clutter.BoxLayout({spacing: 6})});
        this.foot = new St.BoxLayout({style_class: 'ld-foot', reactive: true, x_align: Clutter.ActorAlign.END, y_align: Clutter.ActorAlign.CENTER});
        this.foot.x_expand = true;
        this._buildModeSwitch();
        this.footRow = new St.Widget({layout_manager: new Clutter.BinLayout()});
        [this.modeSwitch, this.foot].forEach(child => this.footRow.add_child(child));
        this.slider = new Slider(this.settings.get_int('curve') / Style.CURVE_MAX);
        this.slider.accessible_name = _('Curvature');
        this.slider.y_align = Clutter.ActorAlign.CENTER;
        this.slider.connect('notify::value', () => {
            if (this.sliderFollows)
                return;
            const value = Math.round(this.slider.value * Style.CURVE_MAX);
            this.settings.set_int('curve', Math.abs(value - 50) < 3 ? 50 : value);
        });
        this.degreeLabel = label('', '', {width: 40});
        this.fadeSlider = new Slider(this.settings.get_int('side-fade') / 100);
        this.fadeSlider.accessible_name = _('Transparency at the sides');
        this.fadeSlider.y_align = Clutter.ActorAlign.CENTER;
        this.fadeSlider.connect('notify::value', () => {
            if (!this.sliderFollows)
                this.settings.set_int('side-fade', Math.round(this.fadeSlider.value * 100));
        });
        this.controls = new St.BoxLayout({style_class: 'ld-foot', y_align: Clutter.ActorAlign.CENTER});
        this.flatLabel = label(_('flat'));
        for (const child of [label(_('Side fade')), this.fadeSlider, label(_('Curvature')), this.flatLabel, this.slider, this.degreeLabel])
            this.controls.add_child(child);
        this.foot.add_child(this.controls);
        this.menuToggle = this._toggle(_('Folder menu'), 'app-menu', _('Right-click an app: move it or add it to the dashboard'));
        this.controls.add_child(this.menuToggle);
        this.toggle = this._toggle(_('Settings'), 'show-controls', _('Show settings in Launch Deck'));
        this.foot.add_child(this.toggle);
        this._syncControls();

        this.hall.add_child(this.ring);
        this.hall.add_child(this.arc);
        for (const child of [this.back, ...this.beam, this.trail, this.dots, this.hall, this.sayRow, this.eye, this.ruler, this.footRow])
            this.actor.add_child(child);
        this._syncSay();
        this._layerBeam();
        Main.uiGroup.add_child(this.actor);

        // Vor allen anderen, sonst behielten die Knöpfe der Leiste den Mausklick für sich
        this.actor.connect('captured-event', (_, event) => this._moveGroups(event));
        this.actor.connect('button-press-event', (_, event) => this._press(event));
        this.actor.connect('motion-event', (_, event) => this._motion(event));
        this.actor.connect('button-release-event', (_, event) => this._release(event));
        this.actor.connect('scroll-event', (_, event) => this._scroll(event));
        this.entry.clutter_text.connect('key-press-event', (_, event) => this._key(event));
        this.entry.clutter_text.connect('text-changed', () => this.opened && this._search());

        this.clock = new Clutter.Timeline({actor: this.actor, duration: 1000, repeat_count: -1});
        this.clock.connect('new-frame', () => this._tick());
    }

    /** Beschrifteter Schalter für eine Ja-Nein-Einstellung. */
    _toggle(text, key, hint) {
        const knob = new St.Widget({style_class: 'ld-toggle-knob', width: 14, height: 14, x: 3, y: 3});
        const track = new St.Widget({style_class: 'ld-toggle', width: 38, height: 20, y_align: Clutter.ActorAlign.CENTER, layout_manager: new Clutter.FixedLayout()});
        track.add_child(knob);
        const box = new St.BoxLayout({style_class: 'ld-foot'});
        box.add_child(label(text));
        box.add_child(track);
        const button = new St.Button({child: box, can_focus: false, y_align: Clutter.ActorAlign.CENTER, accessible_name: hint});
        button.connect('clicked', () => this.settings.set_boolean(key, !this.settings.get_boolean(key)));
        const sync = () => {
            button.checked = this.settings.get_boolean(key);
            knob.ease({translation_x: button.checked ? 18 : 0, duration: this.opened ? this._ms(180) : 0, mode: EASE_OUT_CUBIC});
        };
        this._listen(this.settings, `changed::${key}`, sync);
        sync();
        return button;
    }

    /** Der Schalter ganz rechts blendet die übrigen Einstellungen in der Fußzeile ein und aus. */
    /** Suchleiste mit Hinweisen. Ausgeblendet kommt sie nur, solange man sie braucht: beim Suchen, Umbenennen und für eine Auswahl. */
    _syncSay() {
        const wanted = this.settings.get_boolean('show-search');
        this.eye.child.icon_name = wanted ? 'view-reveal-symbolic' : 'view-conceal-symbolic';
        this.eye.accessible_name = wanted ? _('Hide search bar') : _('Show search bar');
        const shown = wanted || this.query !== '' || !!this.renamer || this.picked.size > 0;
        if (shown === this.sayShown)
            return;
        this.sayShown = shown;
        // Nicht versteckt, sondern unsichtbar aus dem Bild geschoben: So nimmt das Suchfeld weiter Tasten an, fängt aber keine Maus
        const away = -10000;
        this.say.remove_all_transitions();
        if (shown)
            this.say.translation_y = 0;
        this.say.ease({opacity: shown ? 255 : 0, duration: this.opened ? this._ms(180) : 0, mode: EASE_OUT_CUBIC, onComplete: () => (this.say.translation_y = shown ? 0 : away)});
    }

    _syncControls() {
        const shown = this.settings.get_boolean('show-controls');
        const duration = this.opened ? this._ms(180) : 0;
        for (const part of [this.controls, this.modeSwitch]) {
            if (shown)
                part.show();
            part.ease({opacity: shown ? 255 : 0, duration, mode: EASE_OUT_CUBIC, onComplete: () => (part.visible = shown)});
        }
        if (this.opened && shown)
            this._fitFoot();
        this._wake(); // die Zahnräder an den Ordnern gehören dazu
    }

    /** Schalter unten links: nach dem Öffnen zur Fläche wechseln oder im Launch Deck bleiben. */
    _buildModeSwitch() {
        this.modeSwitch = new St.BoxLayout({style_class: 'ld-foot', reactive: true, x_expand: true, x_align: Clutter.ActorAlign.START, y_align: Clutter.ActorAlign.CENTER});
        this.modeLabel = label(_('After clicking an app'));
        this.modeSwitch.add_child(this.modeLabel);
        const box = new St.BoxLayout({style_class: 'ld-switch'});
        this.modeSwitch.add_child(box);
        this.modeButtons = [['wechseln', _('Go to workspace')], ['bleiben', _('Stay here')]].map(([mode, text]) => {
            const button = new St.Button({label: text, style_class: 'ld-switch-item', can_focus: false, accessible_name: fill(_('After the click: {action}'), {action: text})});
            button.connect('clicked', () => this.settings.set_string('after-launch', mode));
            box.add_child(button);
            return {mode, button};
        });
        this._syncMode();
    }

    _syncMode() {
        const now = this.settings.get_string('after-launch');
        this.modeButtons.forEach(({mode, button}) => (button.checked = mode === now));
        if (this.opened)
            this._mark();
    }

    /** Bleibt das Launch Deck nach dem Start offen? Umschalt+Enter kehrt die Einstellung einmalig um. */
    _stays(state) {
        return (this.settings.get_string('after-launch') === 'bleiben') !== ((state & Clutter.ModifierType.SHIFT_MASK) !== 0);
    }

    /** Programme schon im Leerlauf aufbauen, damit das Öffnen nicht stockt. */
    _prepareSoon() {
        if (this.prepareTimer)
            GLib.source_remove(this.prepareTimer);
        this.prepareTimer = GLib.timeout_add(GLib.PRIORITY_LOW, 700, () => {
            this.prepareTimer = 0;
            if (!this.opened && !this.closing)
                this._prepare();
            return GLib.SOURCE_REMOVE;
        });
    }

    _prepare() {
        if (!this.dirty || !Main.layoutManager.primaryMonitor)
            return;
        this.dirty = false;
        this.colors = Style.colors(this.settings);
        this._measure();
        this.ring.destroy_all_children();
        this.ruler.destroy_all_children();
        this.tiles = [];
        this.groups = [];
        const system = Shell.AppSystem.get_default();
        const lookup = ids => ids.map(id => system.lookup_app(id)).filter(Boolean);
        for (const {name, color, dim, items} of Groups.visible(this.settings)) {
            const entries = items.map(item => ({...item, apps: lookup(item.ids ?? [item.id])})).filter(({apps}) => apps.length);
            if (!entries.length && items.length)
                continue; // Programme, die die Shell nicht kennt
            const group = {name, color: '', dim, index: this.groups.length};
            group.actor = new Schrift(Groups.title(name), 'ld-group', {reactive: true, pivot_point: new Graphene.Point({x: 0, y: 0.5})});
            group.actor.group = group;
            this.ring.add_child(group.actor);
            // Dreht sich um dieselbe Kante wie der Titel und liegt darum mit ihm in einer Ebene
            group.gear = new St.Bin({style_class: 'ld-folder-gear', reactive: true, track_hover: true, width: 32, height: 32, x: -34, pivot_point: new Graphene.Point({x: 34 / 32, y: 0.5}), child: new St.Icon({icon_name: 'emblem-system-symbolic', icon_size: 20}), accessible_name: fill(_('Settings for the folder {name}'), {name: Groups.title(name)})});
            group.gear.group = group.gear.settingsOf = group;
            this.ring.add_child(group.gear);
            for (const {sub, first, apps} of entries) {
                if (sub === undefined) {
                    this.tiles.push(this._appTile(apps[0], group));
                    continue;
                }
                const folder = this._folderTile(sub, first, apps, group);
                folder.members = apps.map(app => Object.assign(this._appTile(app, group), {parent: folder}));
                this.tiles.push(folder, ...folder.members);
            }
            group.empty = entries.length ? null : this._emptyFolder(group);
            this._rulerItem(group);
            this._paintFolder(group, color);
            this.groups.push(group);
        }
        this._layout(true);
    }

    /**
     * Verteilt die Kacheln auf ihre Spalten. Ein offener Unterordner belegt eigene Spalten rechts neben seiner Kachel,
     * alles dahinter rückt zur Seite. atOnce: ohne Gleiten.
     */
    _layout(atOnce = false) {
        const open = this.panel ? null : this.unfolded;
        let x = 0;
        for (const group of this.groups) {
            const top = this._topTiles(group);
            const base = Math.max(3, Math.ceil(top.length / ROWS));
            const y = Math.min(0.5, (ROWS - Math.ceil(top.length / base)) / 2);
            top.forEach((tile, i) => (tile.home = {x: x + i % base, y: y + Math.floor(i / base)}));
            let cols = base;
            if (open?.group === group) {
                const {x: column, y: row} = open.home;
                const count = open.members.length, room = ROWS - Math.ceil(y);
                const wide = Math.ceil(count / room), high = Math.ceil(count / wide);
                const start = y + clamp(row - y - Math.floor((high - 1) / 2), 0, room - high);
                top.filter(tile => tile.home.x > column).forEach(tile => (tile.home.x += wide));
                open.members.forEach((tile, i) => (tile.home = {x: column + 1 + i % wide, y: start + Math.floor(i / wide)}));
                open.middle = column + wide / 2;
                cols += wide;
            }
            // Eingeklappt liegen die Programme unsichtbar hinter ihrem Unterordner
            for (const folder of top.filter(({members}) => members)) {
                if (folder === open)
                    continue;
                folder.members.forEach(tile => (tile.home = {...folder.home}));
            }
            Object.assign(group, {x0: x, cols, base, mid: x + (cols - 1) / 2, top: y});
            if (atOnce)
                Object.assign(group, {cx0: group.x0, cmid: group.mid});
            x += cols + 1;
        }
        this.length = x;
        if (atOnce)
            this.tiles.forEach(tile => Object.assign(tile, tile.home, {cx: tile.home.x, cy: tile.home.y}));
    }

    /** Was in einer Gruppe nebeneinander liegt: Programme und Unterordner, ohne deren Inhalt. */
    _topTiles(group) {
        return this.tiles.filter(tile => tile.group === group && !tile.parent);
    }

    /** Alle Programme hinter diesen Kacheln, ein Unterordner zählt mit seinem Inhalt. */
    _apps(tiles) {
        return [...new Set([...tiles].flatMap(({app, members}) => members ? members.map(member => member.app) : [app]))];
    }

    _ids(tiles) {
        return this._apps(tiles).map(app => app.get_id());
    }

    /** Feld in einem leeren Ordner: zeigt ihn und nimmt Programme an. */
    _emptyFolder(group) {
        const {t} = this.g;
        const [width, height] = [Math.round(t * 2.9), Math.round(t * 0.9)];
        const field = new St.Bin({style_class: 'ld-empty', reactive: true, width, height, x: -width / 2, y: -height / 2, pivot_point: new Graphene.Point({x: 0.5, y: 0.5}), child: label(_('Drag apps here'))});
        field.group = group;
        this.ring.add_child(field);
        return field;
    }

    /** Färbt Kacheln und Namensschild eines Ordners; leer: wieder wie üblich. */
    _paintFolder(group, color) {
        group.color = color;
        const dark = color !== '' && Style.needsDarkText(this.colors, color);
        for (const {fill, face} of this.tiles.filter(tile => tile.group === group)) {
            fill.style = color ? `border-image: url("${Style.fillFile(color)}") 16;` : null;
            face[dark ? 'add_style_class_name' : 'remove_style_class_name']('ld-bright');
        }
        group.actor.style = color ? `-ld-fill: ${color}; color: ${dark ? this.colors.background : this.colors.text};` : null;
        group.item.style = color ? `border-color: ${color};` : null;
        if (group.empty)
            group.empty.style = color ? `border-image: url("${Style.fillFile(color)}") 16; color: ${dark ? this.colors.background : this.colors.text};` : null;
    }

    _appTile(app, group) {
        const makeIcon = size => app.create_icon_texture(size);
        return Object.assign(this._tile(group, app.get_name(), makeIcon(Math.round(this.g.t * 0.38))), {app, makeIcon, words: searchWords(app)});
    }

    /** Kachel eines Unterordners: kleine Symbole seiner ersten vier Programme. */
    _folderTile(sub, first, apps, group) {
        const makeIcon = size => {
            const small = Math.floor((size - 14) / 2);
            const box = new St.Widget({style_class: 'ld-mini', width: size, height: size, layout_manager: new Clutter.FixedLayout()});
            apps.slice(0, 4).forEach((app, i) => {
                const icon = app.create_icon_texture(small);
                icon.set_position(5 + i % 2 * (small + 4), 5 + Math.floor(i / 2) * (small + 4));
                box.add_child(icon);
            });
            return box;
        };
        const tile = this._tile(group, sub, makeIcon(Math.round(this.g.t * 0.42)));
        tile.actor.accessible_name = fill(_('Subfolder {name}'), {name: sub});
        tile.face.add_style_class_name('ld-folder');
        return Object.assign(tile, {app: null, sub, first, makeIcon, words: []});
    }

    _tile(group, title, icon) {
        const {t} = this.g;
        const actor = new St.Widget({width: t, height: t, x: -t / 2, y: -t / 2, pivot_point: new Graphene.Point({x: 0.5, y: 0.5}), layout_manager: new Clutter.BinLayout(), accessible_name: title});
        const face = new St.Widget({style_class: 'ld-tile', reactive: true, width: Math.round(t * 0.9), height: Math.round(t * 0.9), x_expand: true, y_expand: true, x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER, layout_manager: new Clutter.BinLayout(), pivot_point: new Graphene.Point({x: 0.5, y: 0.5})});
        const box = column({x_expand: true, y_expand: true, y_align: Clutter.ActorAlign.CENTER});
        icon.x_align = Clutter.ActorAlign.CENTER;
        const name = new Schrift(hyphenate(title), 'ld-name', {width: Math.round(t * 0.9) - 16, lines: 2, x_align: Clutter.ActorAlign.CENTER, style: 'margin-top: 4px;'});
        box.add_child(icon);
        box.add_child(name);
        const badge = new Schrift('', 'ld-badge', {visible: false, x_expand: true, y_expand: true, x_align: Clutter.ActorAlign.END, y_align: Clutter.ActorAlign.START});
        // Füllt nur den Innenraum, je 4 Pixel fehlen; gestreckt reicht die Farbe bis an den Rahmen
        const stretch = face.width / (face.width - 8);
        const fill = new St.Widget({x_expand: true, y_expand: true, pivot_point: new Graphene.Point({x: 0.5, y: 0.5}), scale_x: stretch, scale_y: stretch});
        face.add_child(fill);
        face.add_child(box);
        face.add_child(badge);
        actor.add_child(face);
        this.ring.add_child(actor);
        // members: Kacheln im Unterordner; parent: Unterordner, in dem diese Kachel liegt; floating: sie liegt im Feld statt auf dem Ring
        const tile = {group, actor, face, fill, badge, text: name, members: null, parent: null, floating: false, home: {x: 0, y: 0}, x: 0, y: 0, cx: 0, cy: 0, off: false, shown: 0, name: title.toLowerCase()};
        face.tile = tile; // auf der sichtbaren Kachel, damit Klicks auch beim Hereinklappen stimmen
        return tile;
    }

    _rulerItem(group) {
        const item = new St.Button({label: Groups.title(group.name), style_class: 'ld-ruler-item', x_expand: true, can_focus: false});
        item.get_child()?.clutter_text?.set_ellipsize(Pango.EllipsizeMode.END);
        item.group = group;
        item.connect('clicked', () => {
            this._endRename();
            const again = this._tappedTwice(group);
            this.entry.text = '';
            this._turn(group.index);
            this.selected = this.tiles.find(tile => tile.group === group);
            this.row = 'apps';
            this._mark();
            if (again)
                this._rename(group);
        });
        this.ruler.add_child(item);
        group.item = item;
    }

    // ---------- Programme in Ordner verschieben ----------
    _openMenu(tile, x, y) {
        this._closeMenu();
        const tiles = this.picked.has(tile) ? [...this.picked] : [tile];
        const targets = Groups.targets(this.settings);
        const menu = column({style_class: 'ld-menu', reactive: true});
        if (tiles.length === 1)
            this._subfolderItems(tile, x, y).forEach(item => menu.add_child(item));
        const pinned = Groups.favorites();
        const ids = this._ids(tiles);
        const add = ids.some(id => !pinned.includes(id));
        const from = tiles.every(({group}) => group === tile.group) ? targets.find(({name}) => name === tile.group.name) : null;
        if (from?.favorites) {
            menu.add_child(this._menuItem(fill(_('Remove from “{name}”'), {name: Groups.title(from.name)}), () => this._unstar(tiles, from.name)));
            menu.add_child(label(this.settings.get_boolean('sync-favorites') ? _('also changes the dashboard') : _('stays in the dashboard'), 'ld-menu-note'));
        }
        menu.add_child(this._menuItem(add ? _('Add to dashboard') : _('Remove from dashboard'), () => this._pinToDash(tiles, add)));
        // Aus eigenen Ordnern lassen sich Programme entfernen; sie kommen zurück in den Ordner ihrer Art
        if (from && Groups.isOwn(from)) {
            const homes = Groups.homes(this.settings, ids);
            menu.add_child(this._menuItem(fill(_('Remove from “{name}”'), {name: Groups.title(from.name)}), () => this._sendHome(tiles, homes)));
            menu.add_child(label(fill(_('Back to: {names}'), {names: this._titles(homes)}), 'ld-menu-note'));
        }
        menu.add_child(label(fill(_('Move {what} to'), {what: this._what(tiles)}), 'ld-menu-title'));
        for (const {name, favorites} of targets) {
            const here = tiles.every(({group}) => group.name === name);
            const item = new St.Button({label: here ? fill(_('{name} (already here)'), {name: Groups.title(name)}) : Groups.title(name), style_class: 'ld-menu-item', x_expand: true, can_focus: false, reactive: !here});
            item.get_child().x_align = Clutter.ActorAlign.START;
            item.get_child().x_expand = true;
            if (here)
                item.add_style_pseudo_class('insensitive');
            item.connect('clicked', () => this._moveTo(tiles, name));
            menu.add_child(item);
            if (favorites && this.settings.get_boolean('sync-favorites'))
                menu.add_child(label(_('also changes the dashboard'), 'ld-menu-note'));
        }
        menu.add_child(this._menuItem(_('New folder …'), () => this._newFolder(tiles)));
        this._showMenu(menu, x, y);
        this.selected = tile;
        this.row = 'apps';
        this._mark();
    }

    _unstar(tiles, name) {
        this._closeMenu();
        const what = this._what(tiles);
        Groups.unstar(this.settings, this._ids(tiles));
        groupProfiles.keep(this.settings);
        this._rebuildGroups();
        this.hint.text = fill(_('{what}: no longer in “{name}”'), {what, name: Groups.title(name)});
    }

    _titles(homes) {
        return [...homes.keys()].map(Groups.title).join(', ');
    }

    /** Legt Programme aus einem eigenen Ordner zurück in die Ordner ihrer Art. Gelöscht wird nichts. */
    _sendHome(tiles, homes) {
        this._closeMenu();
        const what = this._what(tiles);
        for (const [name, ids] of homes)
            Groups.move(this.settings, ids, name, {unpin: false});
        groupProfiles.keep(this.settings);
        this._rebuildGroups();
        this.hint.text = fill(_('{what}: now in “{name}”'), {what, name: this._titles(homes)});
    }

    _pinToDash(tiles, add) {
        this._closeMenu();
        const what = this._what(tiles);
        Groups.pin(this.settings, this._ids(tiles), add);
        groupProfiles.keep(this.settings);
        this._rebuildGroups();
        this.hint.text = fill(add ? _('{what}: now in the dashboard') : _('{what}: no longer in the dashboard'), {what});
    }

    /** Name des Programms oder Unterordners, sonst die Anzahl der Programme. */
    _what(tiles) {
        return tiles.length === 1 ? this._titleOf(tiles[0]) : n_('{count} app', '{count} apps', this._apps(tiles).length);
    }

    _titleOf({app, sub}) {
        return app?.get_name() ?? sub;
    }

    /** Menüeinträge für einen Unterordner und für ein Programm darin. */
    _subfolderItems(tile, x, y) {
        if (tile.parent) {
            return [this._menuItem(fill(_('Remove from “{name}”'), {name: tile.parent.sub}), () => {
                const top = this._topTiles(tile.group);
                this._moveTo([tile], tile.group.name, {before: this._firstId(top[top.indexOf(tile.parent) + 1])});
            })];
        }
        if (!tile.members)
            return [];
        return [
            this._menuItem(_('Open all apps'), () => {
                this._closeMenu();
                this._launchFolder(tile);
            }),
            this._menuItem(_('Rename'), () => {
                this._closeMenu();
                this._renameSub(tile);
            }),
            this._menuItem(_('Dissolve subfolder'), () => {
                this._closeMenu();
                if (!Groups.dissolve(this.settings, tile.group.name, tile.sub))
                    return;
                groupProfiles.keep(this.settings);
                this._rebuildGroups();
                this.hint.text = fill(_('Subfolder “{name}” dissolved'), {name: tile.sub});
            }),
        ];
    }

    /** Programm, vor dem etwas landet, das vor diese Kachel soll. */
    _firstId(tile) {
        return tile?.first ?? tile?.app.get_id() ?? null;
    }

    _menuItem(text, action) {
        const item = new St.Button({label: text, style_class: 'ld-menu-item', x_expand: true, can_focus: false});
        item.get_child().set({x_align: Clutter.ActorAlign.START, x_expand: true});
        item.connect('clicked', action);
        return item;
    }

    _showMenu(menu, x, y) {
        this._closeMenu();
        this.menu = menu;
        this.actor.add_child(menu);
        const [, width] = menu.get_preferred_width(-1), [, height] = menu.get_preferred_height(-1);
        menu.set_position(Math.round(clamp(x + 4, 8, this.g.W - width - 8)), Math.round(clamp(y + 4, 8, this.g.H - height - 8)));
    }

    _closeMenu() {
        const {menu} = this;
        this.menu = null;
        menu?.undo?.(); // eine Farbe, die nur zur Vorschau zu sehen war
        menu?.destroy();
    }

    // ---------- Ordner anlegen und färben ----------
    _newMenu(title) {
        const menu = column({style_class: 'ld-menu', reactive: true});
        menu.add_child(label(title, 'ld-menu-title'));
        return menu;
    }

    /** Einträge zum Abschwächen, Aus- und Einblenden des Favoriten-Ordners; leer, wenn es ihn nicht gibt. */
    _favoritesItems() {
        const starred = Groups.load(this.settings).find(({favorites}) => favorites);
        if (!starred)
            return [];
        const name = Groups.title(starred.name);
        const item = (text, state, done) => this._menuItem(fill(text, {name, percent: this.settings.get_int('dash-visibility')}), () => {
            this._closeMenu();
            Groups.showFavorites(this.settings, state);
            groupProfiles.keep(this.settings);
            this._rebuildGroups();
            done?.();
        });
        if (starred.hidden) {
            return [item(_('Show {name}'), {hidden: false}, () => {
                const group = this.groups.find(other => other.name === starred.name);
                if (group && !this.query) {
                    this._turn(group.index);
                    this.selected = this.tiles.find(tile => tile.group === group) ?? null;
                    this._mark();
                }
            })];
        }
        return [
            starred.dim ? item(_('Show {name} fully'), {dim: false}) : item(_('Dim {name} to {percent} %'), {dim: true}),
            item(_('Hide {name}'), {hidden: true}, () => (this.hint.text = fill(_('{name} hidden, right-click an empty area to show it again'), {name}))),
        ];
    }

    /** Rechtsklick auf eine freie Stelle. */
    _openEmptyMenu(x, y) {
        const items = this._favoritesItems();
        if (!items.length)
            return;
        const menu = column({style_class: 'ld-menu', reactive: true});
        items.forEach(item => menu.add_child(item));
        this._showMenu(menu, x, y);
    }

    _openFolderMenu(group, x, y) {
        const menu = this._newMenu(Groups.title(group.name));
        if (group.name !== Groups.NEW_GROUP) {
            menu.add_child(this._menuItem(_('Rename'), () => {
                this._closeMenu();
                this._rename(group);
            }));
        }
        menu.add_child(this._menuItem(_('New folder …'), () => this._newFolder()));
        const all = Groups.load(this.settings);
        const stored = all.find(({name}) => name === group.name);
        // Beim Favoriten-Ordner selbst alles, bei den anderen nur, um ihn zurückzuholen
        if (stored?.favorites || all.some(other => other.favorites && other.hidden))
            this._favoritesItems().forEach(item => menu.add_child(item));
        menu.add_child(label(_('Background color'), 'ld-menu-title'));
        const own = Groups.savedColors(this.settings).map(color => [_('Custom color'), color]);
        const choices = [[_('No color'), ''], ...Style.FOLDER_COLORS, ...own];
        for (let i = 0; i < choices.length; i += 7) {
            const row = new St.BoxLayout({style_class: 'ld-swatches'});
            for (const [name, color] of choices.slice(i, i + 7)) {
                const swatch = new St.Button({style_class: 'ld-swatch', style: color ? `background-color: ${color};` : null, label: color ? '' : '×', accessible_name: name, can_focus: false, checked: group.color === color});
                swatch.connect('clicked', () => {
                    this._closeMenu();
                    this._setFolderColor(group, color);
                });
                row.add_child(swatch);
            }
            menu.add_child(row);
        }
        menu.add_child(this._menuItem(_('Mix custom color …'), () => this._openMixer(group, x, y)));
        if (stored && !stored.favorites && stored.name !== Groups.NEW_GROUP)
            menu.add_child(this._menuItem(_('Delete folder'), () => this._confirmDelete(group, stored.apps.length, x, y)));
        this._showMenu(menu, x, y);
    }

    _confirmDelete(group, count, x, y) {
        const menu = this._newMenu(fill(_('Delete “{name}”?'), {name: Groups.title(group.name)}));
        menu.add_child(label(count === 0 ? _('The folder is empty.') : n_('The app in it goes to “Unsorted”.', 'The {count} apps in it go to “Unsorted”.', count), 'ld-menu-note'));
        menu.add_child(this._menuItem(_('Delete'), () => this._deleteFolder(group)));
        menu.add_child(this._menuItem(_('Cancel'), () => this._closeMenu()));
        this._showMenu(menu, x, y);
    }

    _deleteFolder(group) {
        this._closeMenu();
        if (!Groups.remove(this.settings, group.name))
            return;
        groupProfiles.keep(this.settings);
        this._rebuildGroups();
        this.hint.text = fill(_('Folder “{name}” deleted'), {name: Groups.title(group.name)});
    }

    /** Drei Regler; der Ordner zeigt die Farbe sofort, gespeichert wird sie erst mit „Übernehmen“. */
    _openMixer(group, x, y) {
        const before = group.color;
        const [hue, saturation, light] = Style.toHsl(before || Style.FOLDER_COLORS[5][1]);
        const parts = [hue / 360, saturation, light];
        const menu = this._newMenu(fill(_('Color for “{name}”'), {name: Groups.title(group.name)}));
        const now = () => Style.fromHsl([parts[0] * 359.9, parts[1], parts[2]]);
        const code = label(now(), 'ld-menu-title');
        [_('Hue'), _('Saturation'), _('Lightness')].forEach((name, i) => {
            const slider = new Slider(parts[i]);
            slider.accessible_name = name;
            slider.connect('notify::value', () => {
                parts[i] = slider.value;
                code.text = now();
                this._paintFolder(group, now());
            });
            menu.add_child(label(name, 'ld-menu-title'));
            menu.add_child(slider);
        });
        menu.add_child(code);
        menu.add_child(this._menuItem(_('Apply and remember color'), () => {
            const color = now();
            menu.undo = null;
            this._closeMenu();
            Groups.saveColor(this.settings, color);
            this._setFolderColor(group, color);
        }));
        menu.add_child(this._menuItem(_('Cancel'), () => this._closeMenu()));
        this._showMenu(menu, x, y);
        menu.undo = () => this._paintFolder(group, before);
        this._paintFolder(group, now());
    }

    _setFolderColor(group, color) {
        Groups.setColor(this.settings, group.name, color);
        groupProfiles.keep(this.settings);
        this._paintFolder(group, color);
    }

    /** Legt einen Ordner an, auf Wunsch gleich mit Programmen, und fragt nach dem Namen. */
    _newFolder(tiles = []) {
        this._closeMenu();
        this._endRename();
        if (this.entry.text)
            this.entry.text = '';
        const ids = this._ids(tiles);
        const name = Groups.add(this.settings);
        if (ids.length)
            Groups.move(this.settings, ids, name, {subs: this._units(tiles)});
        groupProfiles.keep(this.settings);
        this._rebuildGroups();
        const group = this.groups.find(other => other.name === name);
        this._turn(group.index);
        this.selected = this.tiles.find(tile => tile.group === group) ?? null;
        this._mark();
        // Das Eingabefeld braucht die Lage der neuen Leiste, die erst mit dem nächsten Bild feststeht
        this._renameSoon(60, () => this._rename(group));
    }

    _renameSoon(time, action) {
        this._dropRenameTimer();
        this.renameTimer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, time, () => {
            this.renameTimer = 0;
            action();
            return GLib.SOURCE_REMOVE;
        });
    }

    _dropRenameTimer() {
        if (this.renameTimer)
            GLib.source_remove(this.renameTimer);
        this.renameTimer = 0;
    }

    /** Unterordner unter diesen Kacheln, wie Groups.move sie erwartet. */
    _units(tiles) {
        return tiles.filter(({members}) => members).map(({group, sub}) => ({group: group.name, name: sub}));
    }

    /** options wie bei Groups.move. Ein Unterordner geht als Ganzes mit. */
    _moveTo(tiles, name, options = {}) {
        this._closeMenu();
        const what = this._what(tiles);
        const moved = Groups.move(this.settings, this._ids(tiles), name, {...options, subs: this._units(tiles)});
        if (!moved)
            return;
        groupProfiles.keep(this.settings);
        this._rebuildGroups();
        this.hint.text = fill(_('{what}: now in “{name}”'), {what, name: moved === true ? Groups.title(name) : moved});
        if (options.onto === undefined)
            return;
        // Der neue Unterordner bekommt gleich seinen Namen, sobald seine Kachel zu sehen ist
        const find = () => this.tiles.find(tile => tile.members && tile.sub === moved && tile.group.name === name);
        this.selected = find() ?? this.selected;
        this._mark();
        this._renameSoon(120, () => {
            const tile = find();
            if (tile && !this.query)
                this._renameSub(tile);
        });
    }

    /** Baut Kacheln und Leiste bei offenem Launch Deck neu auf und bleibt bei derselben Gruppe stehen. */
    _rebuildGroups() {
        this._endOpening();
        const shown = this.groups[this.group]?.name;
        const open = this.unfolded && {group: this.unfolded.group.name, sub: this.unfolded.sub, panel: !!this.panel};
        this._dropPanel();
        this.unfolded = null;
        this._setPicks([]);
        this.selected = this.marked = null;
        this.dirty = true;
        this._prepare();
        this._place();
        this._fillPlates();
        const again = open && this.tiles.find(tile => tile.members && tile.sub === open.sub && tile.group.name === open.group);
        if (again && !this.query) {
            this.unfolded = again;
            this._markOpen(again, true);
            if (open.panel)
                this._showPanel(again, false);
            this._layout(true);
        }
        const index = this.groups.findIndex(({name}) => name === shown);
        this._placeTiles(this.query);
        this._turn(index < 0 ? Math.min(this.group, this.groups.length - 1) : index);
        if (this.query)
            this.goal = 0;
        this.selected = (open?.panel && this.unfolded?.members[0]) || (this.tiles.find(tile => this.query ? !tile.off : tile.group.index === this.group) ?? null);
        this._pose();
        this._mark();
    }

    // ---------- Gruppen umbenennen ----------
    _tappedTwice(group) {
        const now = GLib.get_monotonic_time() / 1000;
        const {groupTap: last} = this;
        const twice = last?.group === group && now - last.time < 400;
        this.groupTap = twice ? null : {group, time: now};
        return twice;
    }

    _rename(group) {
        this._editName(group.item, Groups.title(group.name), _('Group name'), text => this._saveName(group, text));
    }

    _renameSub(tile) {
        this._editName(tile.text, tile.sub, _('Folder name'), text => {
            const name = text.trim();
            if (name === tile.sub)
                return '';
            const problem = Groups.renameSub(this.settings, tile.group.name, tile.sub, name);
            if (problem)
                return problem;
            groupProfiles.keep(this.settings);
            tile.sub = name;
            tile.name = name.toLowerCase();
            tile.text.text = hyphenate(name);
            tile.actor.accessible_name = fill(_('Subfolder {name}'), {name});
            if (this.panel?.folder === tile)
                this.panel.title.text = name;
            this._mark();
            return '';
        });
    }

    /** Eingabefeld über einem Namen. Enter und ein Klick daneben speichern, Esc verwirft. save gibt den Hinderungsgrund zurück. */
    _editName(actor, now, title, save) {
        this._endRename();
        if (!this.opened || this.busy)
            return;
        const {x, y, w, h} = this._bounds(actor);
        if (![x, y, w, h].every(Number.isFinite))
            return;
        const width = Math.max(w, 240);
        const field = new St.Entry({text: now, style_class: 'ld-rename', can_focus: true, accessible_name: title, width, x: clamp(x, 8, this.g.W - width - 8), y, height: Math.max(h, 36)});
        const text = field.clutter_text;
        text.max_length = 40;
        this.renamer = {save, field};
        this._syncSay();
        this.actor.add_child(field);
        text.connect('key-press-event', (_, event) => {
            const symbol = event.get_key_symbol();
            if (symbol === Clutter.KEY_Escape) {
                this._endRename(false);
            } else if ([Clutter.KEY_Return, Clutter.KEY_KP_Enter, Clutter.KEY_ISO_Enter].includes(symbol)) {
                const problem = save(field.text);
                if (problem)
                    this.hint.text = problem;
                else
                    this._endRename(false);
            } else {
                return EVENT_PROPAGATE;
            }
            return EVENT_STOP;
        });
        field.grab_key_focus();
        text.set_selection(0, -1);
        text.connect('key-focus-out', () => this._endRename());
        this.hint.text = _('Enter saves, Esc cancels');
    }

    _endRename(keep = true) {
        const {renamer} = this;
        if (!renamer)
            return;
        this.renamer = null; // zuerst, weil das Feld beim Entfernen den Fokus verliert
        if (keep)
            renamer.save(renamer.field.text);
        if (this.opened)
            this.entry.grab_key_focus();
        renamer.field.destroy();
        this._syncSay();
        this._hint();
    }

    /** Speichert den Namen und gibt sonst den Hinderungsgrund zurück. */
    _saveName(shown, text) {
        const name = Groups.key(text.trim());
        if (name === shown.name)
            return '';
        const groups = Groups.load(this.settings);
        const group = groups.find(other => other.name === shown.name);
        if (!group)
            return _('This group no longer exists.');
        const problem = Groups.nameProblem(groups, group, name);
        if (problem)
            return problem;
        group.name = name;
        Groups.save(this.settings, groups);
        groupProfiles.keep(this.settings);
        shown.name = name;
        shown.actor.text = shown.item.label = Groups.title(name);
        return '';
    }

    /** Alle Maße folgen dem Bildschirm; die Krümmung ist der Kehrwert des Radius. */
    _measure() {
        const monitor = Main.layoutManager.primaryMonitor;
        const {width: W, height: H} = monitor;
        const curve = this.settings.get_int('curve');
        const bend = 50 / Math.max(curve, 0.8);
        // Bis 100 schrumpft nur der Radius. Darüber wächst der Winkel je Spalte und Fläche, bis beide Reihen den Halbkreis füllen.
        const far = clamp((curve - 100) / (Style.CURVE_MAX - 100), 0, 1);
        const reach = 1 + far / 2;
        const t = Math.round(Math.min(W / 5.4, H * 0.445 / ROWS, 180) * SIZE[this.settings.get_string('size')]);
        const wide = Math.max(640, W * 0.62) * Math.max(bend, 0.5);
        const step = Math.max(t / wide, lerp(t / wide, rad(18), far));
        const R = t / step;
        const count = global.workspace_manager.n_workspaces;
        let pw = Math.min(Math.max(W / 8.7, 170), H * 0.19 * W / H);
        const fit = count * pw * 1.13 < W * 0.92;
        const turn = 0.1 * (1 - far); // so weit dreht sich der Bogen zur gewählten Fläche
        let pstep, WR;
        const bow = () => {
            const flat = pw * 1.13 / (Math.max(700, W * 1.05) * Math.max(bend, 0.5));
            pstep = Math.max(flat, lerp(flat, fit ? Math.min(rad(36), Math.PI / count) : rad(30), far));
            WR = pw * 1.13 / pstep;
        };
        bow();
        // Stark gebogen kommt die äußerste Fläche weit nach vorn. Alle werden kleiner, bis sie samt Titel ins Bild passt.
        const sticksOut = () => {
            const angle = Math.min(Math.PI / 2, ((count - 1) * (0.5 + turn / 2) + 0.5) * pstep);
            const z = WR * (1 - Math.cos(angle)), near = PERSPECTIVE / (PERSPECTIVE - z);
            // Der Bogen ist um 5 Grad geneigt, nach vorn sinkt er darum etwas ab
            const top = H * 0.42 + (z * Math.sin(rad(5)) - H * 0.245 - pw * H / W / 2 - 28) * near;
            return WR * Math.sin(angle) * near > W / 2 - 8 || top < 4;
        };
        while (fit && pw > 130 && sticksOut()) {
            pw *= 0.97;
            bow();
        }
        // Wie viel Grad des Rings wirklich zu sehen sind; schwach gebogen begrenzt ihn der Bildrand
        let half = 0.1;
        while (half < 60 * reach && R * Math.sin(rad(half)) * PERSPECTIVE / (PERSPECTIVE - R * (1 - Math.cos(rad(half)))) < W / 2)
            half += 0.1;
        const V = Math.max(3, Math.min(W / t - 2, 11, Math.PI / 2 * reach * R / t));
        // Versetzt läuft die Leitung unter der Suchleiste vorbei, sonst liegt sie dahinter
        const apart = this.settings.get_string('line') === 'versetzt';
        this.g = {reach, turn, degrees: Math.round(half * 2), half: rad(half), monitor, W, H, t, R, WR, V, pw, step, pstep, fit, ringY: H * 0.635, arcY: H * 0.175, sayY: H * (apart ? 0.3 : 0.325), lineY: H * (apart ? 0.338 : 0.325), count};
    }

    _place() {
        this.degreeLabel.text = `${this.g.degrees}°`;
        const {monitor, W, H, ringY, arcY, sayY} = this.g;
        this.actor.set_position(monitor.x, monitor.y);
        for (const child of [this.actor, this.back, this.hall])
            child.set_size(W, H);
        this.ring.set_position(W / 2, ringY);
        this.arc.set_position(W / 2, arcY);
        this.sayRow.set_position(0, sayY - 24);
        this.sayRow.set_size(W, 48);
        this.eye.set_position(W - 52, 16);
        const margin = Math.round(W * 0.14);
        this.ruler.set_position(margin, H - 92);
        this.ruler.set_size(W - 2 * margin, 40);
        this.ruler.get_children().forEach((item, i) => item.set_width((W - 2 * margin) * this.groups[i].base / this.groups.reduce((sum, group) => sum + group.base, 0) - 6));
        // Auf schmaleren Bildschirmen braucht die Fußzeile mehr Breite als die Leiste darüber
        const edge = W < 2300 ? Math.round(W * 0.035) : margin;
        this.footRow.set_position(edge, H - 44);
        this.footRow.set_size(W - 2 * edge, 32);

        // Die Bühne hat ein festes Auge über ihrer Mitte. Scherung und Streckung entlang z
        // verschieben es über diesen Bildschirm, auch wenn mehrere angeschlossen sind.
        const eye = global.stage.height / 2 / Math.tan(rad(30));
        const depth = eye / PERSPECTIVE;
        const kx = -(monitor.x + W / 2 - global.stage.width / 2) / eye, ky = -(monitor.y + H * 0.42 - global.stage.height / 2) / eye;
        const matrix = new Graphene.Matrix();
        matrix.init_from_float([1, 0, 0, 0, 0, 1, 0, 0, kx * depth, ky * depth, depth, 0, 0, 0, 0, 1]);
        this.hall.set_child_transform(matrix);
    }

    /** Wie lang die Texte sind, hängt von der Sprache ab. Wird es eng, schrumpfen erst die Regler, dann entfallen die entbehrlichen Beschriftungen. Erst sichtbar hat der Text seine Schriftgröße. */
    _fitFoot() {
        const room = this.footRow.width;
        const wide = actor => actor.get_preferred_width(-1)[1];
        for (const [texts, width] of [[2, 190], [2, 150], [2, 110], [1, 150], [1, 110], [0, 110], [0, 80], [0, 50]]) {
            this.modeLabel.visible = texts > 0;
            this.flatLabel.visible = texts > 1;
            [this.slider, this.fadeSlider].forEach(slider => (slider.style = `width: ${width}px;`));
            if (wide(this.modeSwitch) + wide(this.controls) + wide(this.toggle) + 48 <= room)
                return;
        }
    }

    // ---------- Arbeitsflächen ----------
    _plateName(index) {
        return fill(_('Workspace {number}'), {number: this.numbers.of(index)});
    }

    _buildPlates() {
        this.arc.destroy_all_children();
        const {W, H, monitor, count, pw} = this.g;
        const zoom = W / pw;
        this.plates = Array.from({length: count}, (_, index) => {
            const actor = new St.Widget({reactive: true, width: W, height: H, x: -W / 2, y: -H / 2, pivot_point: new Graphene.Point({x: 0.5, y: 0.5})});
            const body = new Clutter.Actor({width: W, height: H, clip_to_allocation: true});
            const paper = new Clutter.Actor({width: W, height: H});
            const windows = new Clutter.Actor({width: W, height: H});
            // In Anzeigegröße gezeichnet und mit der Fläche vergrößert, so bleibt er scharf.
            // Er liegt über der Schnittkante von body, die gekippt immer zackig ist.
            const frame = new St.Widget({style_class: 'ld-frame', width: pw + 2 * RIM, height: H / zoom + 2 * RIM, x: -RIM * zoom, y: -RIM * zoom, scale_x: zoom, scale_y: zoom});
            [paper, windows].forEach(child => body.add_child(child));
            const flash = new St.Widget({style_class: 'ld-flash', visible: false, width: frame.width, height: frame.height, x: frame.x, y: frame.y, scale_x: zoom, scale_y: zoom});
            [body, frame, flash].forEach(child => actor.add_child(child));
            const title = new Schrift(this._plateName(index), 'ld-plate-name', {reactive: true, pivot_point: new Graphene.Point({x: 0, y: 1})});
            this.arc.add_child(actor);
            this.arc.add_child(title);
            // Diese Werte gehören anderen Extensions: slide und slideGoal sind der Versatz in Plätzen, slideTime die Dauer
            // des Gleitens in Millisekunden (null: wie im Launch Deck üblich), alpha die Deckkraft einer Fläche
            const plate = {slide: 0, slideGoal: 0, slideTime: null, glide: null, alpha: 1, index, actor, body, windows, frame, flash, title, manager: new Background.BackgroundManager({container: paper, monitorIndex: monitor.index, controlPosition: false})};
            actor.plate = title.plate = plate;
            actor.connect('destroy', () => plate.manager.destroy());
            return plate;
        });
        this._fillPlates();
    }

    _fillPlates() {
        const {monitor} = this.g;
        const manager = global.workspace_manager;
        for (const plate of this.plates) {
            plate.windows.destroy_all_children();
            plate.title.text = this._plateName(plate.index);
            const workspace = manager.get_workspace_by_index(plate.index);
            plate.workspace = workspace;
            if (!workspace)
                continue;
            for (const source of global.get_window_actors()) {
                const window = source.meta_window;
                if (this.moving.has(window) || window.skip_taskbar || window.minimized || window.get_monitor() !== monitor.index || !window.located_on_workspace(workspace))
                    continue;
                const clone = new Clutter.Clone({source, reactive: true, x: source.x - monitor.x, y: source.y - monitor.y});
                clone.window = window;
                if (window === this.lifted)
                    clone.opacity = 0;
                plate.windows.add_child(clone);
            }
        }
        for (const tile of this.tiles) {
            const where = tile.app ? this._runsOn(tile.app) : -1;
            tile.badge.visible = where >= 0;
            tile.badge.text = where >= 0 ? `${this.numbers.of(where)}` : '';
        }
    }

    /** Eine andere Extension hat Arbeitsflächen umsortiert: Inhalt sofort neu zuordnen, das Ziel wandert mit. */
    _reordered() {
        if (this.pin !== null)
            this.pin = this.plates[this.pin].workspace.index();
        this.current = global.workspace_manager.get_active_workspace_index();
        this._fillPlates();
        this._mark();
    }

    /** Für den Grid Workspace Mover: Ziehen ohne Taste gehört den Fenstern, Arbeitsflächen brauchen die Taste. */
    get windowsFirst() {
        return this.settings.get_string('plain-drag') === 'programme';
    }

    /** Vergisst einen gedrückten Mausknopf, wenn eine andere Extension das Ziehen übernimmt. */
    dropPress() {
        this._dropHold();
        this._cancelGroupDrag();
        this.press = this.tap = this.middleTile = null;
    }

    _refillSoon() {
        if (this.refillTimer)
            return;
        this.refillTimer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 120, () => {
            this.refillTimer = 0;
            if (this.opened) {
                this.current = global.workspace_manager.get_active_workspace_index();
                this._fillPlates();
                this._mark();
            }
            return GLib.SOURCE_REMOVE;
        });
    }

    _windowsOf(app, index = null) {
        return app.get_windows().filter(window => !window.skip_taskbar && (index === null || this._homeOf(window) === index));
    }

    /** Fläche eines Fensters; wartet es noch auf sein erstes Bild, zählt schon das Ziel. */
    _homeOf(window) {
        return this.moving.get(window)?.index ?? window.get_workspace()?.index() ?? -1;
    }

    /** Fläche, auf der das Programm läuft; die aktuelle geht vor. -1: läuft nicht. */
    _runsOn(app) {
        const places = this._windowsOf(app).map(window => this._homeOf(window)).filter(index => index >= 0);
        return places.includes(this.current) ? this.current : places[0] ?? -1;
    }

    // ---------- Auf und zu ----------
    _overlayKey() {
        if (this.opened)
            this.close(this.current);
        else if (Main.overview.visible)
            Main.overview.hide();
        else
            this.open();
    }

    /** Die Taskleiste hat den Knopf schon als gedrückt gemerkt; ohne Zurücksetzen täte der nächste Klick nichts. */
    _resetAppsButton() {
        if (this.resetIdle)
            return;
        this.resetIdle = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this.resetIdle = 0;
            const {controls} = Main.overview._overview;
            if (!Main.overview.visible && controls.dash.showAppsButton.checked) {
                controls._ignoreShowAppsButtonToggle = true;
                controls.dash.showAppsButton.checked = false;
                controls._ignoreShowAppsButtonToggle = false;
                controls._stateAdjustment.remove_transition('value');
                controls._stateAdjustment.value = ControlsState.HIDDEN;
            }
            return GLib.SOURCE_REMOVE;
        });
    }

    open() {
        if (this.opened || !Main.layoutManager.primaryMonitor || Main.sessionMode.isLocked)
            return;
        this._finishClose();
        try {
            this._open();
        } catch (error) {
            // Ohne Launch Deck darf niemand vor einer toten Taste sitzen.
            console.error(`Launch Deck öffnet nicht: ${error}\n${error.stack}`);
            this._finishClose();
            Main.overview.show();
        }
    }

    _open() {
        this._prepare();
        this._measure();
        this._place();
        this.current = global.workspace_manager.get_active_workspace_index();
        this.hero = this.current;
        Object.assign(this, {pin: null, press: null, drag: null, groupDrag: null, tap: null, busy: false, row: 'apps', selected: null});
        this._buildPlates();
        this.entry.text = '';
        this._placeTiles('');
        this._turn(this.group ?? Math.min(1, this.groups.length - 1));
        this.selected = this.tiles.find(tile => tile.group.index === this.group) ?? null;

        this.actor.opacity = 0;
        this.actor.show();
        this._fitFoot();
        Main.uiGroup.set_child_above_sibling(this.actor, null);
        this.grab = Main.pushModal(this.actor, {actionMode: Shell.ActionMode.OVERVIEW});
        // Bis GNOME 48 get_seat_state, danach is_revoked
        if (this.grab.is_revoked?.() ?? this.grab.get_seat_state() === Clutter.GrabState.NONE) {
            // Ein anderes Programm hält die Eingabe fest, etwa ein offenes Menü.
            this._finishClose();
            return;
        }
        this._holdGestures();
        this.opened = true;
        this._hint();
        this._mark();
        this.turned = this.goal;
        this.arcTurned = this.arcGoal;
        this.stateSignals = [
            [global.workspace_manager, 'workspaces-reordered'], [global.workspace_manager, 'active-workspace-changed'], [global.workspace_manager, 'notify::n-workspaces'], [global.display, 'restacked'],
        ].map(([object, name]) => [object, object.connect(name, () => name.startsWith('notify') ? this.close(null) : name === 'workspaces-reordered' ? this._reordered() : this._refillSoon())]);

        const time = this._ms(520);
        this.actor.ease({opacity: 255, duration: Math.min(time, 160), mode: EASE_OUT_CUBIC});
        // Neu gebaute Kacheln sind noch ausgeblendet; die Animation nimmt aber nur sichtbare mit
        this.tiles.forEach(tile => Object.assign(tile, {cx: tile.x, cy: tile.y, shown: tile.off ? 0 : 1}));
        this._run(0, 1, time);
        this._pose();
        this.tiles.forEach(({face}) => {
            face.remove_all_transitions();
            face.set({opacity: 255, translation_x: 0, translation_y: 0, scale_x: 1, scale_y: 1, rotation_angle_z: 0});
        });
        const chosen = time > 0 ? this.animations.chosen('oeffnen') : null;
        if (chosen) {
            const seen = this.tiles.filter(tile => tile.actor.visible);
            const parts = seen.map(({face, actor, x, y}, index) => ({actor: face, info: {
                x: actor.translation_x, y: actor.translation_y, row: y, away: Math.abs(around(x - this.turned, this.loop)), index, count: seen.length,
            }}));
            this.opening = new Player(chosen, parts, {width: this.g.W, height: this.g.H, place: (face, x, y) => face.set({translation_x: x, translation_y: y})});
            this._stepOpening();
        }
        // Neue und geänderte eigene Animationen gelten ab dem nächsten Öffnen
        this._loadAnimations();
        this.entry.grab_key_focus();
        this._wake();
    }

    _loadAnimations() {
        this.animations.load().catch(error => console.warn(`Launch Deck: Eigene Animationen fehlen: ${error}`));
    }

    _stepOpening() {
        if (!this.opening.step())
            this._endOpening();
    }

    /** Alle Programme an ihren Platz: am Ende oder vorzeitig, etwa beim Tippen oder Schließen. */
    _endOpening() {
        this.opening?.reset();
        this.opening = null;
    }

    /**
     * Fährt den Übergang zwischen Vollbild (0) und Bogen (1). Die Zeitleiste gibt nur den Takt der Bilder,
     * gerechnet wird nach der Systemuhr, weil die Bildzeiten zu schnell laufen können.
     */
    _run(from, to, duration, done) {
        this.transition?.stop();
        this.transition = null;
        this.progress = duration ? from : to;
        this._pose();
        if (!duration) {
            done?.();
            return;
        }
        const start = GLib.get_monotonic_time() / 1000;
        const timeline = new Clutter.Timeline({actor: this.actor, duration: 1000, repeat_count: -1});
        this.transition = timeline;
        timeline.connect('new-frame', () => {
            const time = Math.min(1, (GLib.get_monotonic_time() / 1000 - start) / duration);
            // Sanfter Anfang, damit man sieht, aus welcher Fläche der Zoom kommt
            const share = time < 0.5 ? 4 * time ** 3 : 1 - (2 - 2 * time) ** 3 / 2;
            this.progress = lerp(from, to, share);
            if (to === 0)
                this.actor.opacity = Math.round(255 * clamp((1 - time) / 0.15, 0, 1));
            this._pose();
            if (time < 1)
                return;
            timeline.stop();
            if (this.transition === timeline)
                this.transition = null;
            done?.();
        });
        timeline.start();
    }

    /** Schließt. index: Fläche, zu der gewechselt wird, null: ohne Wechsel. window: Fenster nach vorn holen. quick: kürzerer Zoom. */
    close(index, window = null, quick = false) {
        if (!this.opened)
            return;
        this._endOpening();
        this._cancelGroupDrag();
        this._closeMenu();
        this._endRename();
        this._endNotes();
        this._dropRenameTimer();
        this._moveWaiting();
        this._dropPanel();
        this.opened = false;
        this.closing = true;
        this._dropHold();
        this._dropSlot();
        this._dropGhost();
        this._releaseGrab();
        this.closedAt = this._now();
        const workspace = index === null ? null : global.workspace_manager.get_workspace_by_index(index);
        if (window)
            Main.activateWindow(window);
        else if (workspace && !workspace.active)
            workspace.activate(global.get_current_time());
        this.hero = this.plates[index] ? index : this.current;
        this._hideBeam();
        const time = this._ms(quick ? 220 : 480);
        for (const tile of this.tiles) {
            tile.face.remove_all_transitions();
            if (time)
                tile.face.ease({opacity: 0, translation_y: 50, duration: time / 2, mode: EASE_IN_OUT_QUAD});
        }
        this.actor.remove_all_transitions();
        this.actor.opacity = 255;
        this._run(1, 0, time, () => this._finishClose());
    }

    /** Unter Wayland öffnet ein Wischen mit drei Fingern die Übersicht der Shell, auch hinter dem offenen Launch Deck. Solange es offen ist, ruht diese Geste. */
    _holdGestures() {
        const tracker = Main.overview._swipeTracker;
        if (!tracker?.enabled)
            return;
        tracker.enabled = false;
        this.heldTracker = tracker;
    }

    _releaseGrab() {
        if (this.heldTracker)
            this.heldTracker.enabled = true;
        this.heldTracker = null;
        this.stateSignals?.forEach(([object, id]) => object.disconnect(id));
        this.stateSignals = null;
        if (this.grab)
            Main.popModal(this.grab);
        this.grab = null;
    }

    _finishClose() {
        this.opened = false;
        this.closing = false;
        this._endOpening();
        this._closeMenu();
        this._endRename(false);
        this._endNotes();
        this._setPicks([]);
        this._dropPanel();
        if (this.unfolded) {
            this._endUnfolded();
            this._layout(true);
        }
        this._moveWaiting();
        this._releaseGrab();
        this._dropGhost();
        this.transition?.stop();
        this.transition = null;
        this.clock.stop();
        this.actor.remove_all_transitions();
        this.actor.hide();
        this.arc.destroy_all_children();
        this.plates = [];
        if (this.dirty)
            this._prepareSoon();
    }

    // ---------- Drehen und Auswählen ----------
    get query() {
        return this.entry.text.trim().toLowerCase();
    }

    _aim() {
        if (this.drag?.over != null)
            return this.drag.over;
        if (this.pin !== null)
            return this.pin;
        if (this.picked.size)
            return this.current;
        const running = this.selected?.app && this.row === 'apps' ? this._runsOn(this.selected.app) : -1;
        return running < 0 ? this.current : running;
    }

    /** Umfang des Rings in Spalten, wenn die Gruppen endlos laufen, sonst 0. */
    get loop() {
        return !this.query && this.settings.get_boolean('loop') ? this.length ?? 0 : 0;
    }

    _span(group) {
        const slack = Math.max(0, (group.cols - this.g.V) / 2);
        return [group.mid - slack, group.mid + slack];
    }

    _turn(index, at = null) {
        if (!this.groups.length) {
            this.goal = 0;
            return;
        }
        this.group = clamp(index, 0, this.groups.length - 1);
        const [min, max] = this._span(this.groups[this.group]);
        this.goal = clamp(at ?? this.groups[this.group].mid, min, max);
        // Das Ziel bleibt im Grundbereich, stattdessen springt der Stand unsichtbar um ganze Umläufe
        if (this.loop && this.turned !== undefined)
            this.turned = this.goal + around(this.turned - this.goal, this.loop);
        this._wake();
    }

    _stepGroup(direction) {
        if (this.panel)
            this._fold();
        if (this.query || !this.groups.length)
            return;
        const [min, max] = this._span(this.groups[this.group]);
        if (direction > 0 && this.goal < max - 0.1)
            this.goal = Math.min(max, this.goal + this.g.V * 0.8);
        else if (direction < 0 && this.goal > min + 0.1)
            this.goal = Math.max(min, this.goal - this.g.V * 0.8);
        else if (this.groups[this.group + direction] || this.loop)
            this._stepOver(direction);
        this._selectNear();
        this._mark();
    }

    /** Zur Nachbargruppe, endlos auch über das Ende hinaus und immer in Drehrichtung. */
    _stepOver(direction) {
        const count = this.groups.length;
        this._turn((this.group + direction + count) % count, -direction * Infinity);
        const {loop} = this;
        if (loop && (this.goal - this.turned) * direction < -0.01)
            this.turned -= direction * loop;
    }

    /** Nach dem Loslassen auf der nächstgelegenen Gruppe einrasten. */
    _settle() {
        if (this.query) {
            this.goal = 0;
            this._wake();
            return;
        }
        const distance = group => Math.max(0, Math.abs(around(this.goal - group.mid, this.loop)) - (group.cols - 1) / 2);
        const best = this.groups.reduce((a, b) => distance(b) < distance(a) ? b : a, this.groups[0]);
        if (best)
            this._turn(best.index, best.mid + around(this.goal - best.mid, this.loop));
        this._selectNear();
        this._mark();
    }

    _selectNear() {
        if (this.query || (this.selected && Math.abs(around(this.selected.x - this.goal, this.loop)) <= this.g.V / 2 + 0.6))
            return;
        const near = this.tiles.filter(tile => tile.group.index === this.group && !tile.off).sort((a, b) => Math.abs(a.x - this.goal) + a.y * 0.01 - Math.abs(b.x - this.goal) - b.y * 0.01)[0];
        this.selected = near ?? this.selected;
        this.row = 'apps';
    }

    /** Ohne Suchtext liegt jedes Programm in seiner Gruppe, sonst sammeln sich die Treffer in der Mitte. */
    _placeTiles(query) {
        if (!query) {
            for (const tile of this.tiles)
                Object.assign(tile, tile.home, {off: tile.parent !== null && tile.parent !== this.unfolded});
            return [];
        }
        // Zuerst Namen, danach auf Wunsch die Suchbegriffe der Programme: „discord“ findet so auch Vesktop
        const related = this.settings.get_boolean('search-keywords');
        const rank = tile => !tile.app ? 3 : tile.name.startsWith(query) ? 0 : tile.name.includes(query) ? 1 : related && tile.words.some(word => word.startsWith(query)) ? 2 : 3;
        const hits = this.tiles.filter(tile => rank(tile) < 3).sort((a, b) => rank(a) - rank(b)).slice(0, 20);
        this.tiles.forEach(tile => (tile.off = true));
        const cols = clamp(Math.ceil(Math.sqrt(hits.length * 1.6)), 1, Math.min(7, Math.floor(this.g.V) + 1));
        const top = (ROWS - Math.ceil(hits.length / cols)) / 2;
        hits.forEach((tile, i) => Object.assign(tile, {off: false, x: i % cols - (cols - 1) / 2, y: top + Math.floor(i / cols)}));
        return hits;
    }

    _search() {
        this._endOpening();
        this._syncSay();
        if (this.panel) {
            this._endUnfolded();
            this._dropPanel();
        }
        const hits = this._placeTiles(this.query);
        this.row = 'apps';
        if (this.query) {
            this.goal = 0;
            this.selected = hits[0] ?? null;
        } else {
            this._turn(this.group);
            this.selected = this.tiles.find(tile => tile.group.index === this.group) ?? null;
        }
        this._mark();
    }

    _hint() {
        if (!this.g)
            return;
        this.hint.text = this.picked.size ? _('Enter opens all, Esc clears the selection') : this.settings.get_string('click') === 'ziel' ? fill(_('Change target: 1–{last} or click a workspace'), {last: Math.min(9, this.g.count)}) : fill(_('Change target: 1–{last}, click switches'), {last: Math.min(9, this.g.count)});
    }

    // ---------- Mehrere Programme ----------
    _setPicks(tiles) {
        const picks = new Set(tiles);
        const mark = (tile, on) => {
            tile.face[on ? 'add_style_pseudo_class' : 'remove_style_pseudo_class']('checked');
            tile.fill.visible = !on; // die Farbe der Auswahl geht vor
        };
        this.picked.forEach(tile => picks.has(tile) || mark(tile, false));
        picks.forEach(tile => mark(tile, true));
        this.picked = picks;
        if (!picks.size)
            this.anchor = null;
        this.go.visible = picks.size > 0;
        this._syncSay();
        this._hint();
    }

    /**
     * Wie im Dateimanager: Strg nimmt einzelne Programme dazu oder heraus, Umschalt wählt die Reihe
     * ab dem zuletzt angeklickten, beide zusammen fügen eine Reihe hinzu. Eine Reihe bleibt in ihrer Gruppe.
     */
    _pick(tile, state) {
        const more = (state & Clutter.ModifierType.CONTROL_MASK) !== 0;
        const picks = new Set(more ? this.picked : []);
        if (state & Clutter.ModifierType.SHIFT_MASK) {
            const line = this.query ? this.tiles.filter(({off}) => !off).sort((a, b) => a.y - b.y || a.x - b.x) : this.tiles.filter(({group, off}) => group === tile.group && !off);
            if (!line.includes(this.anchor))
                this.anchor = tile;
            const [from, to] = [line.indexOf(this.anchor), line.indexOf(tile)].sort((a, b) => a - b);
            line.slice(from, to + 1).forEach(other => picks.add(other));
        } else {
            if (!picks.delete(tile))
                picks.add(tile);
            this.anchor = tile;
        }
        this._setPicks(picks);
        this._mark();
    }

    /** Die Auswahl, um die es gerade geht; ein einzeln gezogenes Programm oder Fenster geht vor. */
    _batch() {
        return this.drag && (this.drag.window || !this.picked.has(this.selected)) ? [] : [...this.picked];
    }

    /** Kachel, an der die Leitung beginnt. */
    _lead() {
        const batch = this._batch();
        return !batch.length || batch.includes(this.selected) ? this.selected : batch.findLast(tile => tile.actor.visible) ?? batch.at(-1);
    }

    /** Öffnet alle ausgewählten Programme auf einer Fläche. Was dort schon läuft, bleibt, wie es ist. */
    _launchPicked(stay, target = this._aim(), from = null) {
        if (this.busy || !this.picked.size)
            return;
        this._launchMany([...this.picked], this._lead(), stay, target, from);
    }

    /** Öffnet diese Kacheln auf einer Fläche, Unterordner mit allen Programmen darin. */
    _launchMany(tiles, lead, stay, target, from = null) {
        const starts = this._apps(tiles).map(app => ({app, land: this._landing(app, target)}));
        const diverted = starts.filter(({land}) => land !== target);
        this.busy = true;
        this._fly(lead, lead.app ? this._landing(lead.app, target) : target, from ?? (lead.actor.visible ? null : {x: this.g.W / 2, y: this.g.sayY}), stay, () => {
            this.busy = false;
            for (const {app, land} of starts) {
                if (!this._windowsOf(app, land).length)
                    this._start(app, land, stay);
            }
            this._setPicks([]);
            if (stay) {
                this._refillSoon();
                this._mark();
            }
            this._leave(stay, starts.some(({land}) => land === target) ? target : starts[0].land, diverted);
        });
    }

    /** Beschriftung und Markierungen auf den aktuellen Stand bringen. */
    _mark() {
        const aim = this.aimed = this._aim();
        const set = (actor, name, on) => on ? actor.add_style_pseudo_class(name) : actor.remove_style_pseudo_class(name);
        if (this.marked !== this.selected || this.markedRow !== this.row) {
            this.tiles.forEach(tile => set(tile.face, 'selected', tile === this.selected && this.row === 'apps'));
            this.marked = this.selected;
            this.markedRow = this.row;
        }
        this.plates.forEach(({index, body, frame, title}) => {
            set(frame, 'selected', index === aim);
            set(title, 'selected', index === aim);
            set(title, 'checked', index === this.current);
            // Nur der Inhalt wird blasser: durch einen blassen Rahmen schiene die Schnittkante
            body.opacity = index === aim ? 255 : 170;
        });
        this.groups.forEach(group => (group.item.checked = group.index === this.group && !this.query));
        const middle = (this.g.count - 1) / 2;
        if (!this.drag)
            this.arcGoal = this.g.fit ? middle + (aim - middle) * this.g.turn : this.notes[0]?.index ?? aim;

        let name = '', verb = '';
        const batch = this._batch();
        if (this.drag?.window) {
            [name, verb] = [this.drag.window.get_title() ?? _('Window'), _('move to')];
        } else if (batch.length) {
            [name, verb] = [this._what(batch), _('open on')];
        } else if (this.row === 'flaechen') {
            [name, verb] = [_('Switch'), _('to')];
        } else if (!this.selected) {
            name = this.query ? _('No app found') : _('Empty folder');
        } else {
            const {app} = this.selected;
            name = this._titleOf(this.selected);
            verb = !app ? this.drag ? _('open on') : _('middle-click opens all on') : this._windowsOf(app, aim).length && !this.drag ? _('running, jump to') : this._mustMove(app) ? _('bring to') : _('open on');
        }
        this.appLabel.text = name;
        this.verbLabel.text = verb;
        this.targetLabel.text = this._plateName(aim);
        if (this.drag?.slot)
            [this.verbLabel.text, this.targetLabel.text] = this._slotText(this.drag.slot);
        this.verbLabel.visible = this.targetLabel.visible = verb !== '';
        this._wake();
    }

    // ---------- Unterordner ----------
    /** Klappt einen Unterordner auf oder zu. Je nach Einstellung geht er zwischen den Programmen auf oder in einem Feld darüber. */
    _toggleFolder(tile, byKey = false) {
        const now = GLib.get_monotonic_time() / 1000;
        // Ein Doppelklick soll ihn nicht gleich wieder schließen, und in der Suche gibt es keine Ordner
        if (tile.off || this.query || now - (this.unfoldedAt ?? 0) < 350)
            return;
        this.unfoldedAt = now;
        if (this.unfolded === tile) {
            this._fold();
            return;
        }
        this._endOpening();
        this._endUnfolded();
        this._dropPanel();
        this.unfolded = tile;
        this._markOpen(tile, true);
        if (this.settings.get_string('subfolder-view') === 'feld') {
            this._showPanel(tile);
        } else {
            // Die Programme kommen aus der Kachel ihres Unterordners
            for (const member of tile.members) {
                if (member.shown < 0.03)
                    Object.assign(member, {cx: tile.cx, cy: tile.cy, shown: 0.03});
            }
        }
        this._layout();
        this._placeTiles('');
        this._turn(tile.group.index, this.panel ? tile.home.x : tile.middle);
        this.selected = byKey ? tile.members[0] : tile;
        this.row = 'apps';
        this._tidySelection();
        this._mark();
    }

    /** Klappt den offenen Unterordner zu. */
    _fold() {
        const {unfolded: folder} = this;
        if (!folder)
            return;
        this._endUnfolded();
        if (this.panel)
            this._closePanel();
        this._layout();
        if (!this.query) {
            this._placeTiles('');
            this._turn(folder.group.index);
        }
        if (!this.drag)
            this._tidySelection();
        this._mark();
    }

    _endUnfolded() {
        if (this.unfolded)
            this._markOpen(this.unfolded, false);
        this.unfolded = null;
    }

    /** Offener Unterordner und seine Programme heben sich von den übrigen ab. */
    _markOpen(folder, on) {
        for (const {face} of [folder, ...folder.members])
            face[on ? 'add_style_class_name' : 'remove_style_class_name']('ld-open');
    }

    /** Eingeklappte Programme sind weder gewählt noch ausgewählt. */
    _tidySelection() {
        if (this.query)
            return;
        const hidden = tile => tile.parent !== null && tile.parent !== this.unfolded;
        if (this.selected && hidden(this.selected))
            this.selected = this.selected.parent;
        if ([...this.picked].some(hidden))
            this._setPicks([...this.picked].filter(tile => !hidden(tile)));
    }

    /** Feld über dem Launch Deck. Die Kacheln selbst ziehen hinein, darum gilt darin alles, was sonst auch gilt. */
    _showPanel(folder, animate = true) {
        const {W, H, t, sayY} = this.g;
        const count = folder.members.length, edge = 18, head = 44;
        const cols = Math.min(count, Math.max(Math.ceil(Math.sqrt(count * 1.6)), Math.ceil(count / ROWS)));
        const width = Math.max(cols * t, 260) + 2 * edge, height = Math.ceil(count / cols) * t + head + edge;
        const panel = new St.Widget({style_class: 'ld-panel', reactive: true, width, height, layout_manager: new Clutter.FixedLayout(), pivot_point: new Graphene.Point({x: 0.5, y: 0.5})});
        const title = label(folder.sub, 'ld-panel-title', {x: edge, y: 8, width: width - 2 * edge});
        panel.add_child(title);
        const left = (width - cols * t) / 2;
        folder.members.forEach((tile, i) => {
            tile.floating = true;
            tile.cell = {x: i % cols, y: Math.floor(i / cols)};
            this.ring.remove_child(tile.actor);
            tile.actor.set({x: left + tile.cell.x * t, y: head + tile.cell.y * t, translation_x: 0, translation_y: 0, translation_z: 0, rotation_angle_y: 0, scale_x: 1, scale_y: 1, opacity: 255, visible: true});
            panel.add_child(tile.actor);
        });
        this.panel = Object.assign(panel, {folder, title});
        this.actor.add_child(panel);
        const top = sayY + 34, bottom = H - 100;
        // Sehr viele Programme: das ganze Feld wird kleiner
        const scale = Math.min(1, (W - 40) / width, (bottom - top) / height);
        panel.set_position(Math.round((W - width) / 2), Math.round((top + bottom - height) / 2));
        const from = this._bounds(folder.face);
        if (!animate || !this._ms(100) || !Number.isFinite(from.x)) {
            panel.set({scale_x: scale, scale_y: scale});
            return;
        }
        panel.set({opacity: 0, scale_x: 0.2, scale_y: 0.2, translation_x: from.x + from.w / 2 - panel.x - width / 2, translation_y: from.y + from.h / 2 - panel.y - height / 2});
        panel.ease({opacity: 255, scale_x: scale, scale_y: scale, translation_x: 0, translation_y: 0, duration: this._ms(260), mode: EASE_OUT_CUBIC});
    }

    _closePanel() {
        const {panel} = this;
        const to = this._bounds(panel.folder.face);
        if (!this._ms(100) || !Number.isFinite(to.x)) {
            this._dropPanel();
            return;
        }
        panel.closing = true;
        panel.ease({
            opacity: 0, scale_x: 0.2, scale_y: 0.2, translation_x: to.x + to.w / 2 - panel.x - panel.width / 2, translation_y: to.y + to.h / 2 - panel.y - panel.height / 2,
            duration: this._ms(180), mode: EASE_OUT_CUBIC, onComplete: () => this._dropPanel(),
        });
    }

    /** Legt die Kacheln zurück auf den Ring und entfernt das Feld. */
    _dropPanel() {
        const {panel} = this;
        if (!panel)
            return;
        this.panel = null;
        panel.remove_all_transitions();
        const {t} = this.g;
        for (const tile of panel.folder.members) {
            panel.remove_child(tile.actor);
            this.ring.add_child(tile.actor);
            tile.actor.set({x: -t / 2, y: -t / 2, visible: false});
            Object.assign(tile, {floating: false, shown: 0, off: true});
        }
        panel.destroy();
    }

    /** Öffnet alle Programme eines Unterordners auf der gewählten Fläche, solche mit Vorgabe auf ihrer eigenen. */
    _launchFolder(tile) {
        if (this.busy)
            return;
        const target = this._aim();
        if (this.settings.get_string('subfolder-launch') === 'bleiben') {
            this._launchMany([tile], tile, true, target);
            return;
        }
        // Wie bei einem einzelnen Programm: sofort wechseln, ohne Flug und Hinweis
        const starts = this._apps([tile]).map(app => ({app, land: this._landing(app, target)}));
        for (const {app, land} of starts) {
            if (!this._windowsOf(app, land).length)
                this._start(app, land, false);
        }
        this.close(starts.some(({land}) => land === target) ? target : starts[0].land, null, true);
    }

    // ---------- Bild ----------
    _sideFadeChanged() {
        this.sliderFollows = true;
        this.fadeSlider.value = this.settings.get_int('side-fade') / 100;
        this.sliderFollows = false;
        if (this.opened)
            this._pose();
    }

    _curveChanged() {
        this.sliderFollows = true;
        this.slider.value = this.settings.get_int('curve') / Style.CURVE_MAX;
        this.sliderFollows = false;
        if (!this.g)
            return;
        this._measure();
        if (!this.opened)
            return;
        if (!this.query)
            this._turn(this.group, this.goal);
        this.degreeLabel.text = `${this.g.degrees}°`;
        this._mark();
        this._pose();
        this._wake();
    }

    _wake() {
        this.calm = 0;
        if (this.opened && !this.clock.is_playing())
            this.clock.start();
    }

    /** Gleitet in fester Zeit zum Ziel; ein neues Ziel oder ein Sprung von außen beginnt neu. */
    _glide(plate, now) {
        if (plate.glide?.goal !== plate.slideGoal || plate.glide.at !== plate.slide)
            plate.glide = {from: plate.slide, goal: plate.slideGoal, start: now};
        const {from, goal, start} = plate.glide;
        const share = plate.slideTime > 0 && St.Settings.get().enable_animations ? Math.min(1, (now - start) / plate.slideTime) : 1;
        plate.glide.at = share < 1 ? lerp(from, goal, 1 - (1 - share) ** 2) : goal;
        return plate.glide.at;
    }

    _tick() {
        const now = GLib.get_monotonic_time() / 1000;
        const delta = clamp(now - (this.ticked ?? now), 1, 50);
        this.ticked = now;
        const share = this._ms(100) ? 1 - Math.exp(-delta / 85) : 1;
        const near = (value, goal) => Math.abs(goal - value) < 0.002 ? goal : value + (goal - value) * share;
        if (this.groupDrag)
            this._followGroup(delta);
        const before = [this.turned, this.arcTurned];
        this.turned = near(this.turned, this.goal);
        this.arcTurned = near(this.arcTurned, this.arcGoal);
        let moving = before[0] !== this.turned || before[1] !== this.arcTurned;
        for (const tile of this.tiles) {
            if (tile.floating || (tile.cx === tile.x && tile.cy === tile.y && tile.shown === (tile.off ? 0 : 1)))
                continue;
            tile.cx = tile.shown < 0.02 ? tile.x : near(tile.cx, tile.x);
            tile.cy = tile.shown < 0.02 ? tile.y : near(tile.cy, tile.y);
            tile.shown = near(tile.shown, tile.off ? 0 : 1);
            moving = true;
        }
        for (const group of this.groups) {
            if (group.cx0 === group.x0 && group.cmid === group.mid)
                continue;
            group.cx0 = near(group.cx0, group.x0);
            group.cmid = near(group.cmid, group.mid);
            moving = true;
        }
        for (const plate of this.plates) {
            if (plate.slide === plate.slideGoal)
                continue;
            plate.slide = plate.slideTime === null ? near(plate.slide, plate.slideGoal) : this._glide(plate, now);
            moving = true;
        }
        if (this.opening) {
            this._stepOpening();
            this.calm = 0;
        }
        if (this.flight) {
            this._stepFlight();
            this.calm = 0;
        }
        if (moving || this.drag || this.groupDrag)
            this.calm = 0;
        if (moving || this.calm < 2)
            this._pose();
        this._drawBeam();
        this._placeNotes();
        // Die Leitung läuft weiter, solange das Launch Deck offen ist; ohne Animationen ruht alles.
        if (++this.calm > 20 && !St.Settings.get().enable_animations)
            this.clock.stop();
    }

    /** Setzt alle Körper auf ihre Zylinder. Das Auge steht innen, darum kommen die Seiten nach vorn. */
    _pose() {
        const {W, H, t, R, WR, step, pstep, pw, reach} = this.g;
        const open = this.progress ?? 1;
        const put = (actor, angle, radius, y, z = 0) => {
            actor.translation_x = radius * Math.sin(angle);
            actor.translation_y = y;
            actor.translation_z = radius * (1 - Math.cos(angle)) + z;
            actor.rotation_angle_y = -angle * 180 / Math.PI;
        };
        // Zu den Seiten hin durchsichtiger, gemessen am sichtbaren Teil: so wirkt der Regler bei jeder Krümmung gleich.
        // Ganz am Ende des Bogens verschwindet alles auf den letzten anderthalb Grad.
        const veil = this.settings.get_int('side-fade') / 100;
        const fade = (angle, end, span) => clamp((rad(end * reach) - Math.abs(angle)) / rad(1.5), 0, 1) * (1 - veil * Math.min(1, Math.abs(angle) / span) ** 1.5);
        const {half} = this.g;
        const outer = Math.min(rad(64 * reach), this.plates.length / 2 * pstep);
        const {loop} = this;
        // Gegenüber der Mitte springen Kacheln von einer Seite zur anderen, dort sind sie unsichtbar
        const seam = way => loop ? clamp(loop / 2 - Math.abs(way), 0, 1) : 1;
        const lifted = this.groupDrag?.group; // die gerade verschobene Gruppe ist blasser
        // In der Suche zählt der Treffer, nicht sein Ordner
        const dimmed = this.query ? 1 : this.settings.get_int('dash-visibility') / 100;
        const pale = group => group.dim ? dimmed : 1;
        for (const tile of this.tiles) {
            if (tile.floating)
                continue;
            const way = around(tile.cx - this.turned, loop);
            const angle = way * step;
            const shown = Math.abs(way) * t > W * 0.8 ? 0 : fade(angle, 60, half) * tile.shown * seam(way) * pale(tile.group);
            tile.actor.visible = shown > 0.01;
            if (!tile.actor.visible)
                continue;
            tile.actor.opacity = Math.round(shown * (tile.group === lifted ? 150 : 255));
            put(tile.actor, angle, R, (tile.cy - (ROWS - 1) / 2) * t);
            // Aus einem Unterordner wachsen die Programme heraus und schrumpfen wieder hinein
            const size = tile.parent ? lerp(0.35, 1, tile.shown) : 1;
            tile.actor.set({scale_x: size, scale_y: size});
        }
        const gears = this.settings.get_boolean('show-controls');
        for (const group of this.groups) {
            const way = around(group.cx0 - 0.45 - this.turned, loop);
            const angle = way * step;
            const shown = this.query ? 0 : fade(angle, 56, half) * open * seam(way) * pale(group);
            group.actor.visible = shown > 0.01 && Math.abs(way) * t < W * 0.8;
            group.actor.opacity = Math.round(shown * 255);
            const top = (group.top - ROWS / 2) * t - group.actor.height - 2;
            put(group.actor, angle, R, top);
            group.gear.visible = group.actor.visible && gears;
            group.gear.opacity = group.actor.opacity;
            put(group.gear, angle, R, top + (group.actor.height - group.gear.height) / 2);
            if (group.empty) {
                const turn = around(group.cmid - this.turned, loop) * step;
                const seen = this.query ? 0 : fade(turn, 56, half) * open * seam(around(group.cmid - this.turned, loop));
                group.empty.visible = seen > 0.01 && Math.abs(turn / step) * t < W * 0.8;
                group.empty.opacity = Math.round(seen * 255);
                put(group.empty, turn, R, (group.top - (ROWS - 1) / 2) * t);
            }
        }

        const scale = pw / W, ph = H * scale;
        this.arc.rotation_angle_x = -5 * open;
        for (const {index, actor, frame, title, slide, alpha} of this.plates) {
            const angle = (index + slide - this.arcTurned) * pstep;
            // Die gewählte Fläche bleibt immer deutlich
            const shown = (index === this.aimed ? fade(angle, 64, Infinity) : fade(angle, 64, outer)) * alpha;
            const hero = index === this.hero && open < 1;
            put(actor, angle, WR, 0);
            let size = scale;
            if (hero) {
                // Die aktuelle Fläche kippt aus dem Vollbild in ihren Platz im Bogen
                actor.translation_x *= open;
                actor.translation_y = lerp(H / 2 - this.g.arcY, 0, open);
                actor.translation_z *= open;
                actor.rotation_angle_y *= open;
                size = lerp(1, scale, open);
            }
            actor.rotation_angle_x = hero ? Math.sin(Math.PI * open) * 16 : 0;
            actor.set({scale_x: size, scale_y: size, scale_z: size});
            frame.opacity = hero ? Math.round(255 * open ** 4) : 255;
            actor.visible = shown > 0.01 && (hero || open > 0.05);
            actor.opacity = hero ? 255 : Math.round(255 * open * shown);
            title.visible = actor.visible;
            title.opacity = Math.round(255 * shown * open * open);
            put(title, angle - pstep / 1.13 / 2, WR, -ph / 2 - title.height - 3);
        }
        for (const child of [this.sayRow, this.eye, this.ruler, this.footRow])
            child.opacity = Math.round(255 * clamp(open * 1.6 - 0.6, 0, 1));
        if (this.raisedHero !== this.hero || open < 1) {
            const actor = this.plates[this.hero]?.actor;
            if (actor)
                this.arc.set_child_above_sibling(actor, null);
            this.raisedHero = this.hero;
        }
    }

    /** Lage eines Körpers auf dem Bildschirm, bezogen auf das Launch Deck. */
    _bounds(actor) {
        const rect = actor.get_transformed_extents();
        const {monitor} = this.g;
        return {x: rect.origin.x - monitor.x, y: rect.origin.y - monitor.y, w: rect.size.width, h: rect.size.height};
    }

    _buildDots() {
        this.dots.destroy_all_children();
        for (let i = this.settings.get_int('pulse-dots'); i > 0; i--)
            this.dots.add_child(new St.Widget({style_class: 'ld-dot', width: 6, height: 6}));
        this._wake();
    }

    _hideBeam() {
        this.beam.forEach(part => part.hide());
        this.trail.hide();
        this.dots.hide();
    }

    _drawBeam() {
        const plate = this.plates[this._aim()];
        const lead = this._lead();
        const visible = this.settings.get_boolean('show-line') && !this.opening && this.opened && this.progress === 1 && plate?.actor.visible && !this.busy && this.row === 'apps' && !this.drag?.window && !this.drag?.slot && lead && (this.drag || lead.actor.visible);
        if (!visible) {
            this._hideBeam();
            return;
        }
        const to = this._bounds(plate.actor), from = this._bounds(lead.face);
        // Eine eben erst eingeblendete Kachel hat noch keine Lage
        if (![to.x, to.y, from.x, from.y].every(Number.isFinite)) {
            this._hideBeam();
            return;
        }
        const path = this.settings.get_string('line-path') === 'luecken' && !this.drag && !lead.floating ? this._aisle(lead, to.x + to.w / 2) : [];
        const X = Math.round(to.x + to.w / 2), Y = Math.round(to.y + to.h);
        const x = Math.round(this.drag ? this.drag.x : from.x + from.w / 2), y = Math.round(this.drag ? this.drag.y - 38 : from.y);
        const middle = Math.round(this.g.lineY);
        const slanted = path.length > 0 && path.at(-1)[1] > middle;
        if (slanted) {
            path.push([path.at(-1)[0], middle], [X, middle], [X, Math.min(Y, middle)]);
        } else {
            // Liegt der Anfang schon über der Querlinie, geht es gleich seitlich weiter
            const height = y < middle + 8 ? Math.max(y, Y) : middle;
            path.splice(0, path.length, [x, Math.max(y, height)], [x, height], [X, height], [X, Math.min(Y, height)]);
        }
        this._drawPath(path, slanted);
        this._moveDots(path);
    }

    /** Weg von der Kachel durch die Lücken bis über die oberste Reihe. Leer, wenn keine Kachel im Weg liegt. */
    _aisle(lead, goalX) {
        const {monitor} = this.g;
        // Die echten Ecken, denn im Halbrund stehen die Kacheln schräg: oben links, oben rechts, unten links, unten rechts
        const corners = tile => tile.face.get_abs_allocation_vertices().map(({x, y}) => [x - monitor.x, y - monitor.y]);
        const at = (x, y) => this.tiles.find(tile => !tile.off && !tile.floating && tile.actor.visible && tile.x === x && tile.y === y);
        const center = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const own = corners(lead);
        const start = center(own[0], own[1]);
        const above = at(lead.x, lead.y - 1);
        if (!above)
            return [];
        const side = goalX < start[0] ? -1 : 1;
        const [, , left, right] = corners(above);
        const path = [start, center(start, center(left, right))];
        for (let y = lead.y - 1, tile = above; tile; tile = at(lead.x, --y)) {
            const near = corners(tile), next = at(lead.x + side, y);
            const far = next && corners(next);
            for (const row of [2, 0]) {
                const edge = near[row + (side > 0 ? 1 : 0)];
                // Am Rand des Ordners fehlt der Nachbar, dort läuft die Leitung knapp daneben
                path.push(far ? center(edge, far[row + (side > 0 ? 0 : 1)]) : [edge[0] + side * (near[1][0] - near[0][0]) * 0.08, edge[1]]);
            }
        }
        return path.flat().every(Number.isFinite) ? path : [];
    }

    /** Gerade Wege aus einfachen Kästen; schräge werden gezeichnet, sonst wären ihre Kanten zackig. */
    _drawPath(path, slanted) {
        this.beam.forEach((part, i) => {
            part.visible = !slanted && i < path.length - 1;
            if (!part.visible)
                return;
            const [[ax, ay], [bx, by]] = [path[i], path[i + 1]];
            part.set_position(Math.min(ax, bx) - 1, Math.min(ay, by) - 1);
            part.set_size(Math.abs(bx - ax) + 2, Math.abs(by - ay) + 2);
        });
        this.trail.visible = slanted;
        const key = slanted ? path.flat().map(value => value.toFixed(1)).join() : '';
        if (!slanted || key === this.trail.key)
            return;
        const xs = path.map(([x]) => x), ys = path.map(([, y]) => y);
        const [left, top] = [Math.floor(Math.min(...xs)) - 3, Math.floor(Math.min(...ys)) - 3];
        this.trail.set_position(left, top);
        this.trail.set_size(Math.ceil(Math.max(...xs)) + 3 - left, Math.ceil(Math.max(...ys)) + 3 - top);
        Object.assign(this.trail, {key, path: path.map(([x, y]) => [x - left, y - top])});
        this.trail.queue_repaint();
    }

    _paintTrail(area) {
        const cr = area.get_context();
        const [r, g, b] = [1, 3, 5].map(at => parseInt(this.colors.accent.slice(at, at + 2), 16) / 255);
        cr.setSourceRGBA(r, g, b, 1);
        cr.setLineWidth(2);
        cr.setLineJoin(1); // rund
        area.path?.forEach(([x, y]) => cr.lineTo(x, y));
        cr.stroke();
        cr.$dispose();
    }

    _moveDots(path) {
        const lengths = path.slice(1).map(([x, y], i) => Math.hypot(x - path[i][0], y - path[i][1]));
        const length = lengths.reduce((sum, part) => sum + part, 0);
        this.dots.visible = length > 30 && St.Settings.get().enable_animations;
        // Aufsummiert, damit ein neues Tempo die Punkte nicht springen lässt
        // und nach der Systemuhr, weil die Bildzeiten bei mehreren Monitoren zu schnell laufen können
        const now = GLib.get_monotonic_time() / 1e6;
        const passed = Math.min(0.1, now - (this.pulseTime ?? now));
        this.pulseTime = now;
        this.pulse = (this.pulse + passed * PULSE * this.settings.get_int('pulse-speed') / 100) % 1;
        this.dots.get_children().forEach((dot, i, {length: count}) => {
            let way = (this.pulse + i / count) % 1 * length, part = 0;
            while (part < lengths.length - 1 && way > lengths[part])
                way -= lengths[part++];
            const share = lengths[part] ? Math.min(1, way / lengths[part]) : 0;
            const [[ax, ay], [bx, by]] = [path[part], path[part + 1]];
            dot.set_position(Math.round(lerp(ax, bx, share)) - 3, Math.round(lerp(ay, by, share)) - 3);
        });
    }

    /** Vor oder hinter die Programme; hinter der Suchleiste bleibt die Leitung immer. */
    _layerBeam() {
        const front = this.settings.get_string('line-path') === 'oben' ? this.sayRow : this.hall;
        for (const part of [...this.beam, this.trail, this.dots])
            this.actor.set_child_below_sibling(part, front);
        this._wake();
    }

    // ---------- Starten ----------
    /** Programme mit nur einem Fenster lassen sich nicht noch einmal öffnen, ihr Fenster zieht dann um. */
    _mustMove(app) {
        return this._windowsOf(app).length > 0 && !app.can_open_new_window();
    }

    _launch(tile, stay, target = this._aim(), from = null) {
        if (this.busy)
            return;
        const {app} = tile;
        const [there] = this._windowsOf(app, target);
        // Zu starten gibt es nichts, darum geht es auch mit „hier bleiben“ zum offenen Fenster
        if (there && !from) {
            this.close(target, there, this._skipsFlight(false));
            return;
        }
        const land = this._landing(app, target);
        this.busy = true;
        this._fly(tile, land, from, stay, () => {
            this.busy = false;
            const moved = this._start(app, land, stay);
            if (stay)
                this._refillSoon();
            this._leave(stay, land, land === target ? [] : [{app, land}], moved);
        });
    }

    /** Mittlere Maustaste: startet und wechselt sofort auf die Fläche, ohne Flug und Hinweis und unabhängig vom Schalter unten links. */
    _launchAndGo(tile) {
        if (tile.members) {
            this._launchFolder(tile);
            return;
        }
        if (this.busy)
            return;
        const {app} = tile;
        const land = this._landing(app, this._aim());
        const window = this._windowsOf(app, land)[0] ?? this._start(app, land, false);
        this.close(land, window, true);
    }

    // ---------- Vorgabe-Arbeitsflächen (Auto Move Windows) ----------
    /** Fläche, auf die Auto Move Windows dieses Programm immer legt, sonst null. */
    _ruleFor(app) {
        const mover = Main.extensionManager.lookup(AUTO_MOVE);
        if (mover?.state !== 1) // 1: eingeschaltet, in GNOME 46 wie 50
            return null;
        try {
            const rule = mover.stateObj.getSettings().get_strv('application-list').map(entry => entry.split(':')).find(([id]) => id === app.get_id());
            const index = parseInt(rule?.[1]) - 1;
            return index >= 0 ? index : null;
        } catch (error) {
            console.warn(`Launch Deck: Die Vorgaben von Auto Move Windows sind nicht lesbar: ${error.message}`);
            return null;
        }
    }

    /** Wo das Programm wirklich aufgeht. Ein schon offenes Fenster, das nur umzieht, betrifft die Vorgabe nicht. */
    _landing(app, target) {
        return this._mustMove(app) ? target : this._ruleFor(app) ?? target;
    }

    /** Nach dem Start: bleiben oder wechseln, bei abweichender Vorgabe erst nach dem Hinweis. */
    _leave(stay, index, diverted, window = null) {
        this._endNotes();
        if (diverted.length)
            this._showNotes(diverted);
        if (stay && this.notes.length)
            this._noteTimer(7000, () => this._endNotes());
        else if (!stay && this.notes.length)
            this._noteTimer(2600, () => this.close(index, window));
        else if (!stay)
            this.close(index, window, this._skipsFlight(stay));
    }

    _noteTimer(time, action) {
        this.noteTimer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, time, () => {
            this.noteTimer = 0;
            action();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** Lässt die Vorgabe-Flächen dreimal blinken und hängt je Programm eine Zeile wie in einem Verzeichnisbaum darunter. */
    _showNotes(diverted) {
        const text = ({app, land}) => fill(_('{app} has a fixed workspace: {workspace}'), {app: app.get_name(), workspace: this._plateName(land)});
        const shown = diverted.filter(({land}) => this.plates[land]);
        // Auto Move Windows legt fehlende Flächen erst an, die haben hier noch kein Bild
        diverted.filter(entry => !shown.includes(entry)).forEach(entry => Main.notify('Launch Deck', text(entry)));
        // Zeilen zur Bildmitte hin; die äußere Fläche bekommt die tiefere Zeile, damit sich nichts kreuzt
        const left = ({land}) => land > (this.g.count - 1) / 2;
        shown.sort((a, b) => left(a) - left(b) || (left(a) ? a.land - b.land : b.land - a.land));
        const rows = shown.slice(0, 3);
        this.notes = rows.map((entry, row) => {
            const rest = row === rows.length - 1 ? shown.length - rows.length : 0;
            const note = {
                index: entry.land, row, left: left(entry),
                trunk: new St.Widget({style_class: 'ld-note-line'}), branch: new St.Widget({style_class: 'ld-note-line'}),
                text: label(text(entry) + (rest ? ` ${n_('(and {count} more)', '(and {count} more)', rest)}` : ''), 'ld-note'),
            };
            [note.trunk, note.branch, note.text].forEach(part => this.actor.add_child(part));
            return note;
        });
        for (const index of new Set(shown.map(({land}) => land))) {
            const {flash} = this.plates[index];
            flash.opacity = 255;
            flash.show();
            // Sechs halbe Durchgänge ab voll sichtbar, also dreimal aus und wieder an
            if (this._ms(100))
                flash.ease({opacity: 0, duration: 230, mode: EASE_IN_OUT_QUAD, repeatCount: 5, autoReverse: true, onStopped: () => (flash.opacity = 255)});
        }
        this._mark();
        this._placeNotes();
    }

    _placeNotes() {
        for (const {index, row, left, trunk, branch, text} of this.notes) {
            const {x, y, w, h} = this._bounds(this.plates[index].actor);
            if (![x, y, w, h].every(Number.isFinite))
                continue;
            const [, width] = text.get_preferred_width(-1), [, height] = text.get_preferred_height(-1);
            const X = Math.round(left ? x + w - 22 : x + 20), top = Math.round(y + h), middle = top + 16 + row * NOTE_ROW;
            trunk.set_position(X, top);
            trunk.set_size(2, middle - top + 1);
            branch.set_position(left ? X - 18 : X, middle - 1);
            branch.set_size(20, 2);
            text.set_position(Math.round(left ? X - 22 - width : X + 24), Math.round(middle - height / 2));
        }
    }

    _endNotes() {
        if (this.noteTimer)
            GLib.source_remove(this.noteTimer);
        this.noteTimer = 0;
        const {notes} = this;
        this.notes = [];
        for (const {index, trunk, branch, text} of notes) {
            const flash = this.plates[index]?.flash;
            flash?.remove_all_transitions();
            flash?.hide();
            [trunk, branch, text].forEach(part => part.destroy());
        }
    }

    /**
     * Öffnet das Programm auf der Fläche oder holt sein einziges Fenster dorthin und gibt dieses zurück.
     * Wayland-Programme zeichnen auf einer unsichtbaren Fläche nichts, ihre Vorschau bliebe leer. Bleibt das
     * Launch Deck offen, starten sie darum verdeckt auf der aktuellen Fläche (-1) und _bring holt sie zum Ziel.
     */
    _start(app, target, stay) {
        try {
            if (this._mustMove(app)) {
                const [window] = this._windowsOf(app);
                window.change_workspace_by_index(target, false);
                return window;
            }
            this._expect(app, target);
            const place = WAYLAND && stay ? -1 : target;
            if (app.state === Shell.AppState.STOPPED)
                app.activate_full(place, global.get_current_time());
            else
                app.open_new_window(place);
        } catch (error) {
            Main.notifyError('Launch Deck', fill(_('{app} could not be started: {message}'), {app: app.get_name(), message: error.message}));
        }
        return null;
    }

    /** Ohne Flug: ausgeschaltet, oder es wird gewechselt und niemand soll darauf warten. */
    _skipsFlight(stay) {
        return !this.animations.chosen('starten') || (!stay && !this.settings.get_boolean('launch-wait'));
    }

    /** Das Symbol fliegt an der Leitung entlang zur Zielfläche. */
    _fly(tile, target, from, stay, done) {
        const chosen = this._skipsFlight(stay) || !this._ms(100) ? null : this.animations.chosen('starten');
        const plate = this.plates[target];
        if (!chosen || !plate) {
            done();
            return;
        }
        const middle = actor => {
            const {x, y, w, h} = this._bounds(actor);
            // Eine nicht sichtbare Kachel hat noch keine Lage, dann kommt das Symbol von unten
            return Number.isFinite(x + y) ? {x: x + w / 2, y: y + h / 2} : {x: this.g.W / 2, y: this.g.H * 0.75};
        };
        const ghost = this._ghost(tile.makeIcon(48));
        const info = {from: from ?? middle(tile.face), to: middle(plate.actor), line: this.g.lineY, hand: from !== null};
        this.flight = new Player(chosen, [{actor: ghost, info}], {
            width: this.g.W, height: this.g.H, done,
            time: chosen.options.dauer * (from ? 0.45 : 1), // aus der Hand ist der Weg kürzer
            place: (actor, x, y) => actor.set_position(x - 36, y - 36),
        });
        this._stepFlight();
        this._wake();
    }

    _stepFlight() {
        const {flight} = this;
        if (flight.step())
            return;
        this.flight = null;
        this._dropGhost();
        flight.done();
    }

    _ghost(child) {
        this._dropGhost();
        this.ghost = new St.Bin({style_class: 'ld-ghost', width: 72, height: 72, child, pivot_point: new Graphene.Point({x: 0.5, y: 0.5})});
        this.ghost.grip = {x: 36, y: 36};
        this.actor.add_child(this.ghost);
        return this.ghost;
    }

    /** Hebt das Fenster von seiner Fläche ab: seine Vorschau hängt an der gegriffenen Stelle an der Maus. */
    _liftWindow({window, plate, x, y}) {
        const origin = plate?.windows.get_children().find(clone => clone.window === window);
        const {x: left, y: top, w, h} = origin ? this._bounds(origin) : {};
        if (!(w > 0 && h > 0))
            return false;
        this._dropGhost();
        // Schräg stehende Flächen sind nur in der Breite gestaucht, darum gibt die Höhe die Größe vor
        const width = origin.width * h / origin.height;
        this.ghost = new Clutter.Clone({source: origin.source, width, height: h, opacity: 210});
        this.ghost.grip = {x: (x - left) / w * width, y: y - top};
        this.actor.add_child(this.ghost);
        this.lifted = window;
        origin.opacity = 0;
        return true;
    }

    /** Zeigt das abgehobene Fenster wieder auf seiner Fläche. */
    _putBack() {
        if (!this.lifted)
            return;
        for (const {windows} of this.plates) {
            for (const clone of windows.get_children()) {
                if (clone.window === this.lifted)
                    clone.opacity = 255;
            }
        }
        this.lifted = null;
    }

    _dropGhost() {
        if (this.flight) {
            this.flight = null; // abgebrochen, etwa beim Schließen
            this.busy = false;
        }
        const {ghost} = this;
        this.ghost = null;
        ghost?.destroy();
        this._putBack();
    }

    // ---------- Fenster zuteilen ----------
    /**
     * Viele Programme öffnen ihr Fenster auf der gerade sichtbaren Fläche. Darum begleitet ein Auftrag jeden Start:
     * Alle neuen Fenster des Programms kommen auf die gewählte Fläche, bis eines davon ein paar Sekunden stehen bleibt.
     * So zählt auch das Hauptfenster nach einem Startbild.
     */
    _expect(app, index) {
        const order = {app, index, before: new Set(app.get_windows()), got: [], since: this._now(), last: 0};
        order.signal = app.connect('windows-changed', () => app.get_windows().forEach(window => this._assign(window, app)));
        this.orders.push(order);
        this.orderTimer ||= GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, () => {
            this.orders.filter(entry => this._isDone(entry)).forEach(entry => this._dropOrder(entry));
            if (this.orders.length)
                return GLib.SOURCE_CONTINUE;
            this.orderTimer = 0;
            this.assigned.clear();
            return GLib.SOURCE_REMOVE;
        });
    }

    _now() {
        return GLib.get_monotonic_time() / 1e6;
    }

    _isDone({got, since, last}) {
        const stands = got.some(window => window.get_compositor_private() !== null);
        return this._now() - since > 60 || (stands && this._now() - last > 6);
    }

    _dropOrder(order) {
        order.app.disconnect(order.signal);
        this.orders = this.orders.filter(other => other !== order);
    }

    /** Legt ein neues Fenster auf die Fläche des ältesten Auftrags, der noch keines hat, sonst auf die des letzten. */
    _assign(window, app) {
        if (this.assigned.has(window) || window.skip_taskbar || window.is_on_all_workspaces())
            return;
        const orders = this.orders.filter(order => order.app === app && !order.before.has(window));
        const order = orders.find(({got}) => !got.length) ?? orders.at(-1);
        if (order)
            this._bring(window, order);
    }

    _bring(window, order) {
        this.assigned.add(window);
        order.got.push(window);
        order.last = this._now();
        if (window.get_workspace()?.index() !== order.index && global.workspace_manager.get_workspace_by_index(order.index)) {
            if (this.opened && WAYLAND && window.get_client_type() === Meta.WindowClientType.WAYLAND && !order.before.has(window))
                this._moveLater(window, order.index);
            else
                window.change_workspace_by_index(order.index, false);
        }
        if (this.opened)
            this._refillSoon();
    }

    /** Zieht nach dem ersten Bild um, spätestens nach drei Sekunden. */
    _moveLater(window, index) {
        const actor = window.get_compositor_private();
        if (!actor) {
            window.change_workspace_by_index(index, false);
            return;
        }
        const timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 3000, () => {
            this._moveNow(window);
            return GLib.SOURCE_REMOVE;
        });
        this.moving.set(window, {
            index, timer, actor,
            signals: [actor.connect('first-frame', () => this._moveNow(window)), actor.connect('destroy', () => this._stopWaiting(window))],
        });
    }

    _stopWaiting(window) {
        const {timer, actor, signals} = this.moving.get(window);
        this.moving.delete(window);
        GLib.source_remove(timer);
        signals.forEach(id => actor.disconnect(id));
    }

    _moveNow(window) {
        const {index} = this.moving.get(window);
        this._stopWaiting(window);
        // Die Fläche kann inzwischen weggefallen sein
        if (global.workspace_manager.get_workspace_by_index(index))
            window.change_workspace_by_index(index, false);
        if (this.opened)
            this._refillSoon();
    }

    /** Beim Schließen sofort, sonst stünden die Fenster kurz auf der falschen Fläche. */
    _moveWaiting() {
        [...this.moving.keys()].forEach(window => this._moveNow(window));
    }

    /** Meldet sich ein Fenster unter fremdem Namen, verrät sein Prozess, aus welcher .desktop-Datei er gestartet wurde. */
    _windowCreated(window) {
        if (this.opened)
            this._refillSoon();
        if (!this.orders.length)
            return;
        const id = window.connect('shown', () => {
            window.disconnect(id);
            const waiting = this.orders.filter(({got}) => !got.length);
            if (!waiting.length || this.assigned.has(window) || window.get_window_type() !== Meta.WindowType.NORMAL)
                return;
            const own = Shell.WindowTracker.get_default().get_window_app(window);
            if (this.orders.some(({app}) => app === own))
                return; // darum kümmert sich windows-changed
            const file = this._launchedFrom(window.get_pid());
            const order = file && waiting.find(({app}) => app.get_app_info()?.get_filename() === file);
            if (order)
                this._bring(window, order);
        });
    }

    _launchedFrom(pid) {
        try {
            const [, bytes] = GLib.file_get_contents(`/proc/${pid}/environ`);
            const prefix = 'GIO_LAUNCHED_DESKTOP_FILE=';
            return new TextDecoder().decode(bytes).split('\0').find(entry => entry.startsWith(prefix))?.slice(prefix.length) ?? null;
        } catch {
            return null; // Prozess schon beendet oder nicht lesbar
        }
    }

    /** Programme mit nur einer Instanz holen beim zweiten Start ihr altes Fenster nach vorn. Dann zieht dieses um. */
    _windowRaised(window) {
        if (!window || !this.orders.length)
            return;
        const order = this.orders.find(({before, got, since}) => !got.length && before.has(window) && this._now() - since < 5);
        // Gleich nach dem Schließen gibt die Shell den Fokus zurück, das hat nichts mit dem Start zu tun
        if (!order || window.get_workspace()?.index() === order.index || (!this.opened && this._now() - this.closedAt < 0.8))
            return;
        this._bring(window, order);
        if (!this.opened)
            Main.activateWindow(window);
    }

    // ---------- Maus ----------
    _hit(event) {
        let actor = global.stage.get_event_actor(event);
        const hit = {tile: null, plate: null, window: null, group: null, sign: null, gear: false, control: false, menu: false, panel: false};
        for (; actor && actor !== this.actor; actor = actor.get_parent()) {
            hit.tile ??= actor.tile ?? null;
            hit.window ??= actor.window ?? null;
            hit.gear ||= !!actor.settingsOf;
            hit.menu ||= actor === this.menu;
            hit.panel ||= actor === this.panel;
            if (actor.group && !hit.group)
                Object.assign(hit, {group: actor.group, sign: actor});
            hit.plate ??= actor.plate ?? null;
            hit.control ||= actor === this.say || actor === this.ruler || actor === this.foot || actor === this.modeSwitch || actor === this.renamer?.field || actor === this.eye || (this.menu && actor === this.menu);
        }
        return hit;
    }

    _point(event) {
        const [x, y] = event.get_coords();
        return [x - this.g.monitor.x, y - this.g.monitor.y];
    }

    _press(event) {
        const hit = this._hit(event);
        const button = event.get_button();
        const onTile = hit.tile && button === Clutter.BUTTON_SECONDARY && this.opened && !this.busy && (hit.tile.members !== null || hit.tile.parent !== null || this.settings.get_boolean('app-menu'));
        if (this.menu && !hit.control) {
            this._closeMenu();
            if (!onTile && !(hit.group && button === Clutter.BUTTON_SECONDARY))
                return EVENT_STOP;
        }
        // Neben das Feld klicken schließt es; Arbeitsflächen bleiben wählbar
        if (this.panel && this.opened && !hit.panel && !hit.menu && !hit.plate) {
            this._fold();
            if (!hit.control)
                return EVENT_STOP;
        }
        if (onTile) {
            this._endRename();
            this._openMenu(hit.tile, ...this._point(event));
            return EVENT_STOP;
        }
        if (hit.group && this.opened && !this.busy && (button === Clutter.BUTTON_SECONDARY || (hit.gear && button === Clutter.BUTTON_PRIMARY))) {
            this._endRename();
            this._openFolderMenu(hit.group, ...this._point(event));
            return EVENT_STOP;
        }
        if (button === Clutter.BUTTON_SECONDARY && this.opened && !this.busy && !this.renamer && !hit.panel && !hit.control && !hit.tile && !hit.plate && !hit.window) {
            this._openEmptyMenu(...this._point(event));
            return EVENT_STOP;
        }
        if (hit.panel && !hit.tile && !hit.control && !this.renamer) {
            if (button === Clutter.BUTTON_SECONDARY && this.unfolded && this.opened && !this.busy)
                this._openMenu(this.unfolded, ...this._point(event));
            return EVENT_STOP;
        }
        if (hit.group && this.opened && button === Clutter.BUTTON_PRIMARY && this._tappedTwice(hit.group)) {
            this._rename(hit.group);
            return EVENT_STOP;
        }
        if (hit.control || !this.opened)
            return EVENT_PROPAGATE;
        if (this.renamer) {
            // Der Klick neben das Feld speichert nur und startet nichts
            this._endRename();
            return EVENT_STOP;
        }
        // Erst das Loslassen startet, sonst käme es schon beim neuen Fenster an
        this.middleTile = button === Clutter.BUTTON_MIDDLE && !this.press ? hit.tile : null;
        if (button !== Clutter.BUTTON_PRIMARY || this.busy)
            return EVENT_STOP;
        const [x, y] = this._point(event);
        this.press = {...hit, x, y, lastX: x, speed: 0, above: y < this.g.sayY, mode: '', rest: 0};
        // Mit Alt wird sofort sortiert, auch in andere Ordner; in der Suche gibt es keine Ordner
        this.press.sort = hit.tile !== null && !this.query && (event.get_state() & Clutter.ModifierType.MOD1_MASK) !== 0;
        if (hit.tile && !this.press.sort)
            this._holdSoon(this.press);
        this.entry.grab_key_focus();
        return EVENT_STOP;
    }

    _motion(event) {
        if (!this.opened || this.busy)
            return EVENT_PROPAGATE;
        const [x, y] = this._point(event);
        const {press} = this;
        if (!press) {
            // Dreht sich nur das Halbrund unter der ruhenden Maus, bleibt die Auswahl.
            if (x === this.mouseX && y === this.mouseY)
                return EVENT_PROPAGATE;
            [this.mouseX, this.mouseY] = [x, y];
            const {tile} = this._hit(event);
            if (tile && !tile.off && (tile !== this.selected || this.row !== 'apps')) {
                this.selected = tile;
                this.row = 'apps';
                this._mark();
            }
            return EVENT_PROPAGATE;
        }
        const dx = x - press.x, dy = y - press.y;
        if (!press.mode && Math.hypot(dx, dy) > 8) {
            press.mode = press.window || press.sort || (press.tile && Math.abs(dy) > Math.abs(dx)) ? 'greifen' : 'drehen';
            if (press.mode === 'greifen')
                this._startDrag(press);
        }
        if (press.mode === 'drehen') {
            const moved = x - press.lastX;
            [press.lastX, press.speed] = [x, moved];
            if (press.above) {
                press.rest -= moved;
                const steps = Math.trunc(press.rest / (this.g.pw * 0.6));
                if (steps) {
                    press.rest -= steps * this.g.pw * 0.6;
                    this._pinTo(this._aim() + steps);
                }
            } else if (!this.query && this.groups.length) {
                const goal = this.goal - moved / this.g.t;
                this.goal = this.loop ? goal : clamp(goal, this.groups[0].mid - 1.5, this.groups.at(-1).mid + 1.5);
                this.turned = this.goal;
                this._wake();
            }
        }
        if (this.drag) {
            Object.assign(this.drag, {x, y});
            this.ghost?.set_position(x - this.ghost.grip.x, y - this.ghost.grip.y);
            const over = press.sort ? -1 : this.plates.findIndex(({actor}) => {
                const {x: left, y: top, w, h} = this._bounds(actor);
                return actor.visible && x > left && x < left + w && y > top - 24 && y < top + h + 16;
            });
            const found = over < 0 ? null : over;
            if (found !== this.drag.over) {
                this.drag.over = found;
                this._mark();
            }
            this.drag.moved ||= Math.hypot(dx, dy) > 8;
            // Wer ein Programm aus dem Feld zieht, braucht den Platz dahinter
            if (this.panel && !this.panel.closing && !this._inside(event, this.panel))
                this._fold();
            this._showSlot(this.drag.window || this.query || found !== null ? null : this._slotUnder(press.sort || press.tile?.parent ? this._nearest(event, x, y) : this._hit(event), x, y));
        }
        return EVENT_STOP;
    }

    /** Kurz gedrückt halten greift ein Programm, dann lässt es sich auch waagerecht ziehen. */
    _holdSoon(press) {
        this._dropHold();
        this.holdTimer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 350, () => {
            this.holdTimer = 0;
            if (this.press === press && !press.mode && this.opened && !this.busy) {
                press.mode = 'greifen';
                this._startDrag(press);
            }
            return GLib.SOURCE_REMOVE;
        });
    }

    _dropHold() {
        if (this.holdTimer)
            GLib.source_remove(this.holdTimer);
        this.holdTimer = 0;
    }

    /**
     * Ziel beim Ziehen mit Alt und aus einem Unterordner: was unter der Maus liegt, in den Lücken die nächste Kachel; weit daneben nichts.
     * In den Unterordner geht es nur direkt bei seinen Programmen, alles andere darum herum gehört zum Ordner darüber.
     */
    _nearest(event, x, y) {
        const hit = this._hit(event);
        if (hit.tile || hit.group)
            return hit;
        const inPanel = this.panel !== null && !this.panel.closing;
        const near = this.tiles.filter(tile => tile.actor.visible && !tile.off && (!inPanel || tile.floating)).map(tile => {
            const {x: left, y: top, w, h} = this._bounds(tile.face);
            const [dx, dy] = [left + w / 2 - x, top + h / 2 - y];
            return {tile, away: Math.hypot(dx, dy), beside: Math.max(Math.abs(dx) / w, Math.abs(dy) / h) < 0.62};
        }).filter(({tile, beside}) => inPanel || !tile.parent || beside).sort((a, b) => a.away - b.away)[0];
        return near?.away < this.g.t * 2.5 ? {tile: near.tile} : {tile: null};
    }

    /** Was gerade gezogen wird: die Auswahl oder die gegriffene Kachel. */
    _dragged(tile) {
        return this.picked.has(tile) ? [...this.picked] : [tile];
    }

    /** Einfügestelle an der Kachel unter der Maus: links, rechts, darüber oder darunter. In der Mitte entsteht oder füllt sich ein Unterordner. */
    _slotAt(tile, x, y) {
        const dragged = this._dragged(this.press.tile);
        if (!tile || tile.off || dragged.includes(tile))
            return null;
        const {x: left, y: top, w, h} = this._bounds(tile.face);
        const across = (x - left) / w - 0.5, down = (y - top) / h - 0.5;
        const slot = {group: tile.group, face: tile.face, tile, side: across > 0 ? 'right' : 'left', join: false};
        const folders = dragged.some(({members}) => members);
        if (tile.parent)
            return folders ? null : slot; // Unterordner lassen sich nicht verschachteln
        // Auf dem eigenen Unterordner heißt immer: heraus, daneben
        const leaving = dragged.every(({parent}) => parent === tile);
        if (!folders && !leaving && Math.abs(across) < 0.5 - JOIN && Math.abs(down) < 0.5 - JOIN_ROW)
            return {...slot, join: true};
        if (Math.abs(down) > 0.5 - JOIN_ROW && Math.abs(down) > Math.abs(across))
            slot.side = down < 0 ? 'above' : 'below';
        return slot;
    }

    /** Worte in der Suchleiste zu einer Einfügestelle. */
    _slotText({group, tile, join}) {
        if (join && !tile.members)
            return [_('new subfolder with'), this._titleOf(tile)];
        return [_('sort into'), join ? tile.sub : tile?.parent?.sub ?? Groups.title(group.name)];
    }

    /** Neben einer Kachel oder auf dem Namen oder Feld eines Ordners, dann ans Ende. */
    _slotUnder({tile, group, sign}, x, y) {
        return tile ? this._slotAt(tile, x, y) : group ? {group, face: sign, tile: null, side: 'left', join: false} : null;
    }

    _showSlot(slot) {
        const changed = this.drag.slot?.face !== slot?.face || this.drag.slot?.join !== slot?.join;
        this.drag.slot = slot;
        if (changed)
            this._mark();
        if (!slot) {
            this._dropSlot();
            return;
        }
        this.slotMark ??= this._addSlotMark();
        const {x, y, w, h} = this._bounds(slot.face);
        this.slotMark.style_class = slot.join ? 'ld-join' : 'ld-slot';
        this.actor.set_child_above_sibling(this.slotMark, this.ghost && this.ghost.get_parent() === this.actor ? this.ghost : null);
        if (slot.join) {
            this.slotMark.set_position(Math.round(x) - 2, Math.round(y) - 2);
            this.slotMark.set_size(Math.round(w) + 4, Math.round(h) + 4);
            this.hint.text = slot.tile.members ? _('Release to add it to the subfolder') : _('Release to create a subfolder');
            return;
        }
        if (slot.side === 'above' || slot.side === 'below') {
            this.slotMark.set_position(Math.round(x), Math.round(slot.side === 'below' ? y + h + 1 : y - 5));
            this.slotMark.set_size(Math.round(w), 4);
        } else {
            this.slotMark.set_position(Math.round(slot.side === 'right' ? x + w + 1 : x - 5), Math.round(y));
            this.slotMark.set_size(4, Math.round(h));
        }
        this.hint.text = _('Release to place it here');
    }

    _addSlotMark() {
        const mark = new St.Widget({style_class: 'ld-slot'});
        this.actor.add_child(mark);
        return mark;
    }

    _dropSlot() {
        if (!this.slotMark)
            return;
        this.slotMark.destroy();
        this.slotMark = null;
        this._hint();
    }

    /** Legt die gezogene Kachel oder die ganze Auswahl an die Einfügestelle. */
    _sortIn(dragged, {group, tile, side, join}) {
        const tiles = this._dragged(dragged);
        if (join) {
            this._moveTo(tiles, group.name, tile.members ? {into: tile.sub} : {onto: tile.app.get_id()});
            return;
        }
        const row = (tile?.parent ? tile.parent.members : this._topTiles(group)).filter(other => !tiles.includes(other));
        const next = tile ? row[this._placeAt(row, tiles, tile, side)] : undefined;
        this._moveTo(tiles, group.name, {before: this._firstId(next), into: tile?.parent?.sub ?? null});
    }

    /** Stelle in der Reihe, an der das Gezogene links, rechts, über oder unter dieser Kachel liegt. row ist die Reihe ohne das Gezogene. */
    _placeAt(row, tiles, tile, side) {
        const at = row.indexOf(tile);
        if (side === 'left' || side === 'right')
            return at + (side === 'right' ? 1 : 0);
        const added = tiles.filter(({parent}) => !parent).length || 1;
        const cols = Math.max(3, Math.ceil((row.length + added) / ROWS));
        if (side === 'below')
            return Math.min(row.length, at + cols);
        // Was davor eingefügt wird, schiebt die Kachel selbst weiter
        return at < cols ? at : Math.min(at, at + tiles.length - cols);
    }

    _startDrag(press) {
        const app = press.tile ? press.tile.app : Shell.WindowTracker.get_default().get_window_app(press.window);
        if (press.tile) {
            this.selected = press.tile;
            this.row = 'apps';
        }
        this.drag = {window: press.tile ? null : press.window, x: press.x, y: press.y, over: null};
        if (!this.drag.window || !this._liftWindow(press))
            this._ghost(press.tile?.makeIcon(48) ?? app?.create_icon_texture(48) ?? new St.Icon({icon_name: 'window-symbolic', icon_size: 48}));
        this._mark();
    }

    _release(event) {
        if (event.get_button() === Clutter.BUTTON_MIDDLE) {
            const tile = this.middleTile;
            this.middleTile = null;
            if (tile && this.opened && this._hit(event).tile === tile)
                this._launchAndGo(tile);
            return EVENT_STOP;
        }
        const {press, drag} = this;
        this.press = this.drag = null;
        this._dropHold();
        this._dropSlot();
        if (!press || !this.opened)
            return EVENT_PROPAGATE;
        if (drag)
            this._dropGhost();
        // Nur lange gedrückt und nicht bewegt: ein gewöhnlicher Klick
        if (drag && (drag.moved || drag.window)) {
            if (drag.slot && drag.over === null) {
                this._sortIn(press.tile, drag.slot);
                return EVENT_STOP;
            }
            if (drag.over !== null) {
                if (drag.window) {
                    drag.window.change_workspace_by_index(drag.over, false);
                    this._fillPlates(); // sofort, sonst blitzt das Fenster kurz am alten Platz auf
                    this._refillSoon();
                } else {
                    const from = {x: drag.x, y: drag.y};
                    if (this.picked.has(press.tile))
                        this._launchPicked(true, drag.over, from);
                    else if (press.tile.members)
                        this._launchMany([press.tile], press.tile, true, drag.over, from);
                    else
                        this._launch(press.tile, true, drag.over, from);
                }
            }
            if (!this.busy)
                this._tidySelection();
            this._mark();
            return EVENT_STOP;
        }
        if (press.mode === 'drehen') {
            if (!press.above) {
                this.goal -= press.speed * 5 / this.g.t;
                this._settle();
            }
            return EVENT_STOP;
        }
        if (press.sort)
            return EVENT_STOP; // Alt und Klick ohne Ziehen startet nichts
        if (press.tile) {
            this.selected = press.tile;
            this.row = 'apps';
            this._mark();
            const state = event.get_state();
            if (state & (Clutter.ModifierType.CONTROL_MASK | Clutter.ModifierType.SHIFT_MASK)) {
                this._pick(press.tile, state);
            } else if (this.picked.has(press.tile)) {
                this._launchPicked(this._stays(0));
            } else if (press.tile.members) {
                this._setPicks([]);
                this._toggleFolder(press.tile);
            } else {
                this._setPicks([]);
                this._mark();
                this._launch(press.tile, this._stays(0));
            }
        } else {
            if (!press.plate && !press.group && this.picked.size) {
                this._setPicks([]);
                this._mark();
            } else if (!press.plate && !press.group) {
                this._fold();
            }
            this._clickPlate(press);
        }
        return EVENT_STOP;
    }

    // ---------- Gruppen verschieben ----------
    /** Alt und Ziehen am Namen einer Gruppe, über ihren Programmen oder in der Leiste unten. */
    _moveGroups(event) {
        const type = event.type();
        if (type === Clutter.EventType.BUTTON_PRESS && !this.press?.moving) {
            if (!this.opened || this.busy || this.query || event.get_button() !== Clutter.BUTTON_PRIMARY || !(event.get_state() & Clutter.ModifierType.MOD1_MASK))
                return EVENT_PROPAGATE;
            const {group, tile} = this._hit(event);
            if (!group || tile)
                return EVENT_PROPAGATE;
            this._endRename();
            this._closeMenu();
            if (this.panel)
                this._fold();
            // Nach dem Umbenennen oder Abbrechen kann sich die Liste geändert haben
            if (!this.groups.includes(group))
                return EVENT_STOP;
            const [x, y] = this._point(event);
            this.press = {moving: group, x, y};
            this.groupTap = null;
            this.entry.grab_key_focus();
            return EVENT_STOP;
        }
        const {press} = this;
        if (!press?.moving)
            return EVENT_PROPAGATE;
        if (!this.opened) {
            this.press = null;
            return EVENT_PROPAGATE;
        }
        switch (type) {
        case Clutter.EventType.BUTTON_PRESS:
            return EVENT_STOP;
        case Clutter.EventType.MOTION: {
            const [x, y] = this._point(event);
            if (!press.ended && !this.groupDrag && Math.hypot(x - press.x, y - press.y) > 8)
                this._startGroupDrag(press);
            if (this.groupDrag) {
                Object.assign(this.groupDrag, {x, y, bar: this._inside(event, this.ruler)});
                this.ghost?.set_position(x - this.ghost.grip.x, y - this.ghost.grip.y);
                this._wake();
            }
            return EVENT_STOP;
        }
        case Clutter.EventType.BUTTON_RELEASE:
            if (event.get_button() === Clutter.BUTTON_PRIMARY) {
                this.press = null;
                if (this.groupDrag)
                    this._dropGroup();
            }
            return EVENT_STOP;
        default:
            return EVENT_PROPAGATE;
        }
    }

    _startGroupDrag({moving: group, x, y}) {
        this._endOpening();
        const {x: left, y: top, w, h} = this._bounds(this.ruler);
        const bar = x >= left && x <= left + w && y >= top && y <= top + h;
        this.groupDrag = {
            group, x, y, bar, startX: x, live: this.settings.get_string('group-drag') === 'ruecken', before: [...this.groups], order: this.groups,
            // Abstand der gegriffenen Stelle vom Anfang der Gruppe, in Spalten
            grip: bar ? 0 : around(this._columnAt(x) - group.x0, this.loop),
        };
        this._dropGhost();
        this.ghost = new St.Bin({style_class: 'ld-ghost', opacity: 230, child: label(Groups.title(group.name))});
        this.ghost.grip = {x: 24, y: 20};
        this.actor.add_child(this.ghost);
        this.ghost.set_position(x - 24, y - 20);
        this.hint.text = _('Release to place it here');
        if (bar) {
            this._turn(group.index); // zeigt oben, was unten gegriffen ist
            this._selectNear();
            this._mark();
        }
        this._wake();
    }

    /** Waagerechte Stelle auf dem Bildschirm zu einem Winkel auf dem Ring. */
    _screenX(angle) {
        const {W, R} = this.g;
        return W / 2 + R * Math.sin(angle) * PERSPECTIVE / (PERSPECTIVE - R * (1 - Math.cos(angle)));
    }

    /** Umgekehrt: Spalte des Rings unter einer Stelle auf dem Bildschirm. */
    _columnAt(x) {
        let low = -this.g.half, high = this.g.half;
        for (let i = 0; i < 30; i++) {
            const middle = (low + high) / 2;
            if (this._screenX(middle) < x)
                low = middle;
            else
                high = middle;
        }
        return this.turned + low / this.g.step;
    }

    /** Bei jedem Bild: am Rand weiterdrehen und den Platz unter der Maus suchen. Auch bei ruhender Maus dreht sich der Ring darunter. */
    _followGroup(delta) {
        const drag = this.groupDrag;
        const {group, x, bar} = drag;
        if (!bar)
            this._turnAtEdge(drag, delta);
        const others = this.groups.filter(other => other !== group);
        const {loop} = this;
        let at;
        if (bar) {
            at = others.filter(({item}) => {
                const {x: left, w} = this._bounds(item);
                return left + w / 2 < x;
            }).length;
        } else {
            let column = this._columnAt(x) - (drag.live ? drag.grip : 0);
            if (loop)
                column -= Math.floor((column + 0.75) / loop) * loop;
            // Beim Rücken zählt die Lage ohne die gezogene Gruppe. Sie hängt nicht vom Zielplatz ab, darum springt nichts hin und her.
            const gone = other => drag.live && other.index > group.index ? group.cols + 1 : 0;
            at = others.filter(other => other.mid - gone(other) < column).length;
        }
        const order = others.toSpliced(at, 0, group);
        drag.order = order;
        const same = at === group.index;
        if (!drag.live) {
            this._showGap(same ? null : others[at] ?? 'ende', bar);
        } else if (!same) {
            this._arrange(order);
            if (bar)
                this._turn(group.index);
        }
    }

    _turnAtEdge(drag, delta) {
        const {W} = this.g;
        const zone = W * 0.08;
        const {x, startX} = drag;
        const side = x < zone ? -1 : x > W - zone ? 1 : 0;
        // Wer schon am Rand greift, will nicht gleich drehen
        drag.armed ||= !side || (x - startX) * side > 40;
        if (!side || !drag.armed || !this.groups.length)
            return;
        const depth = clamp((side < 0 ? zone - x : x - W + zone) / zone, 0, 1);
        const goal = this.goal + side * (2 + 8 * depth) * delta / 1000;
        this.goal = this.loop ? goal : clamp(goal, this.groups[0].mid - 1.5, this.groups.at(-1).mid + 1.5);
    }

    /** Strich in der Lücke vor einer Gruppe oder am Ende; null: keiner. */
    _showGap(next, bar) {
        const last = this.groups.at(-1);
        let place = null;
        if (next && bar) {
            const {x, y, w, h} = this._bounds((next === 'ende' ? last : next).item);
            place = [next === 'ende' ? x + w + 1 : x - 5, y, h];
        } else if (next) {
            const {W, t, step, half, ringY} = this.g;
            const column = next === 'ende' ? last.x0 + last.cols : next.x0 - 1;
            // Liegt die Lücke außerhalb des Bildes, steht der Strich am Rand
            const angle = clamp(around(column - this.turned, this.loop) * step, -half, half);
            place = [clamp(this._screenX(angle) - 2, 8, W - 12), ringY - ROWS / 2 * t, ROWS * t];
        }
        if (!place) {
            this.slotMark?.hide();
            return;
        }
        this.slotMark ??= this._addSlotMark();
        this.slotMark.show();
        this.slotMark.set_position(Math.round(place[0]), Math.round(place[1]));
        this.slotMark.set_size(4, Math.round(place[2]));
    }

    /** Ordnet die Gruppen neu. Kacheln, Namen und Felder gleiten danach an ihren Platz. */
    _arrange(order) {
        const {loop} = this;
        const shown = this.groups[this.group];
        // Im endlosen Ring ist vom Ende an den Anfang dieselbe Reihe: dann wandert der Blick mit und nichts bewegt sich
        const turned = loop > 0 && order.every((group, i) => order[(i + 1) % order.length].index === (group.index + 1) % order.length);
        const shifts = new Map();
        let x = 0;
        for (const group of order) {
            shifts.set(group, x - group.x0);
            x += group.cols + 1;
        }
        const along = turned ? around(shifts.get(order[0]), loop) : 0;
        // Auf dem kürzeren Weg, auch über das Ende des Rings hinweg
        const from = (now, goal) => goal + around(now + along - goal, loop);
        order.forEach((group, index) => {
            const shift = shifts.get(group);
            group.index = index;
            group.x0 += shift;
            group.mid += shift;
            group.cx0 = from(group.cx0, group.x0);
            group.cmid = from(group.cmid, group.mid);
            this.ruler.set_child_at_index(group.item, index);
        });
        for (const tile of this.tiles) {
            tile.home.x += shifts.get(tile.group);
            tile.x = tile.home.x;
            tile.cx = from(tile.cx, tile.x);
        }
        this.turned += along;
        this.goal += along;
        this.groups = order;
        this.group = shown.index;
        this._wake();
    }

    _endGroupDrag() {
        this.groupDrag = null;
        this._dropSlot();
        this._dropGhost();
    }

    /** Speichert die neue Reihenfolge und dreht zur verschobenen Gruppe. */
    _dropGroup() {
        this._followGroup(0); // die letzte Bewegung kann jünger sein als das letzte Bild
        const {group, order, before} = this.groupDrag;
        this._endGroupDrag();
        if (order.some((other, i) => other !== this.groups[i]))
            this._arrange(order);
        this._turn(group.index);
        this._selectNear();
        this._mark();
        this._hint();
        if (order.every((other, i) => other === before[i]))
            return;
        if (!Groups.reorder(this.settings, group.name, order[group.index + 1]?.name ?? null, order[group.index - 1]?.name ?? null))
            return;
        groupProfiles.keep(this.settings);
        this.hint.text = fill(_('Group “{name}” moved'), {name: Groups.title(group.name)});
    }

    /** Bricht das Verschieben ab: alles steht wieder wie zuvor. */
    _cancelGroupDrag() {
        if (!this.groupDrag)
            return;
        const {group, before} = this.groupDrag;
        this._endGroupDrag();
        if (this.press)
            this.press.ended = true; // der Knopf ist noch gedrückt
        if (before.some((other, i) => other !== this.groups[i]))
            this._arrange(before);
        this._turn(group.index);
        this._hint();
    }

    /** Ein Klick wählt das Ziel, der zweite wechselt hin; auf Wunsch wechselt schon der erste. */
    _clickPlate(press) {
        const now = GLib.get_monotonic_time() / 1000;
        const {tap} = this;
        this.tap = null;
        // Der Bogen kann zwischen den Klicks etwas wandern, darum zählt die Stelle und nicht die Fläche darunter.
        if (tap && now - tap.time < 400 && Math.hypot(press.x - tap.x, press.y - tap.y) < 12) {
            this.close(tap.index, tap.window);
            return;
        }
        if (!press.plate)
            return;
        // Mit einer Auswahl ist die Fläche immer das Ziel
        if (this.settings.get_string('click') === 'wechseln' && !this.picked.size) {
            this.close(press.plate.index, press.window);
            return;
        }
        this.tap = {index: press.plate.index, window: press.window, x: press.x, y: press.y, time: now};
        this._pinTo(press.plate.index);
    }

    _pinTo(index) {
        this.pin = index === null ? null : clamp(index, 0, this.g.count - 1);
        this.row = this.row === 'flaechen' && index !== null ? 'flaechen' : 'apps';
        this._mark();
    }

    _scroll(event) {
        if (!this.opened)
            return EVENT_PROPAGATE;
        if (this.menu && this._inside(event, this.menu))
            return EVENT_PROPAGATE; // die Regler für eigene Farben
        this._closeMenu();
        if (this._hit(event).control && this._inside(event, this.foot))
            return EVENT_PROPAGATE; // der Regler hat sein eigenes Mausrad
        const direction = event.get_scroll_direction();
        const {UP, DOWN, LEFT, RIGHT, SMOOTH} = Clutter.ScrollDirection;
        let step = direction === UP || direction === LEFT ? -1 : direction === DOWN || direction === RIGHT ? 1 : 0;
        if (direction === SMOOTH) {
            const [dx, dy] = event.get_scroll_delta();
            this.scrolled = (this.scrolled ?? 0) + (Math.abs(dx) > Math.abs(dy) ? dx : dy);
            step = Math.trunc(this.scrolled);
            this.scrolled -= step;
        }
        if (!step)
            return EVENT_STOP;
        if (this.settings.get_boolean('reverse-scroll'))
            step = -step;
        // Ein Rad meldet sich oft doppelt oder sehr schnell
        const now = GLib.get_monotonic_time() / 1000;
        if (now - (this.scrollTime ?? 0) < 90)
            return EVENT_STOP;
        this.scrollTime = now;
        if (this._point(event)[1] < this.g.sayY)
            this._pinTo(this._aim() + Math.sign(step));
        else
            this._stepGroup(Math.sign(step));
        return EVENT_STOP;
    }

    _inside(event, actor) {
        const [x, y] = this._point(event);
        const {x: left, y: top, w, h} = this._bounds(actor);
        return x >= left && x <= left + w && y >= top && y <= top + h;
    }

    // ---------- Tastatur ----------
    _key(event) {
        if (!this.opened)
            return EVENT_PROPAGATE;
        const symbol = event.get_key_symbol();
        const state = event.get_state();
        if (this.groupDrag) {
            if (symbol === Clutter.KEY_Escape)
                this._cancelGroupDrag();
            return EVENT_STOP;
        }
        if (this.menu) {
            this._closeMenu();
            if (symbol === Clutter.KEY_Escape)
                return EVENT_STOP;
        }
        if (state & (Clutter.ModifierType.CONTROL_MASK | Clutter.ModifierType.MOD1_MASK | Clutter.ModifierType.SUPER_MASK))
            return EVENT_PROPAGATE;
        if (this.busy)
            return EVENT_STOP;
        const arrow = {[Clutter.KEY_Left]: [-1, 0], [Clutter.KEY_Right]: [1, 0], [Clutter.KEY_Up]: [0, -1], [Clutter.KEY_Down]: [0, 1]}[symbol];
        if (arrow) {
            this._moveSelection(...arrow);
            return EVENT_STOP;
        }
        const digit = parseInt(String.fromCodePoint(Clutter.keysym_to_unicode(symbol) || 32), 10);
        const wanted = digit >= 1 ? this.numbers.find(digit) : -1;
        if (wanted >= 0) {
            this._pinTo(this.pin === wanted ? null : wanted);
            return EVENT_STOP;
        }
        switch (symbol) {
        case Clutter.KEY_F2:
            if (!this.query && this.groups[this.group])
                this._rename(this.groups[this.group]);
            return EVENT_STOP;
        case Clutter.KEY_Page_Down:
        case Clutter.KEY_Page_Up:
            this._stepGroup(symbol === Clutter.KEY_Page_Down ? 1 : -1);
            return EVENT_STOP;
        case Clutter.KEY_Return:
        case Clutter.KEY_KP_Enter:
        case Clutter.KEY_ISO_Enter:
            if (this.picked.size)
                this._launchPicked(this._stays(state));
            else if (this.row === 'flaechen')
                this.close(this._aim());
            else if (this.selected?.members)
                this._toggleFolder(this.selected, true);
            else if (this.selected)
                this._launch(this.selected, this._stays(state));
            return EVENT_STOP;
        case Clutter.KEY_Escape:
            if (this.entry.text) {
                this.entry.text = '';
            } else if (this.picked.size) {
                this._setPicks([]);
                this._mark();
            } else if (this.unfolded) {
                this._fold();
            } else {
                this.close(this.current);
            }
            return EVENT_STOP;
        case Clutter.KEY_Tab:
        case Clutter.KEY_ISO_Left_Tab:
            return EVENT_STOP;
        default:
            return EVENT_PROPAGATE;
        }
    }

    _moveSelection(dx, dy) {
        if (this.row === 'flaechen') {
            if (dx)
                this.pin = clamp(this._aim() + dx, 0, this.g.count - 1);
            else if (dy > 0)
                this.row = 'apps';
            this._mark();
            return;
        }
        const {selected} = this;
        if (!selected) {
            if (dx)
                this._stepGroup(dx); // aus einem leeren Ordner heraus
            return;
        }
        let best = null, bestScore = Infinity;
        // Im Feld bleibt die Auswahl darin
        const inPanel = this.panel !== null && !this.panel.closing;
        const at = tile => inPanel ? tile.cell : tile;
        if (inPanel && !selected.floating) {
            this.selected = this.panel.folder.members[0];
            this._mark();
            return;
        }
        for (const tile of this.tiles) {
            if (tile.off || tile === selected || (inPanel && !tile.floating))
                continue;
            const way = around(at(tile).x - at(selected).x, inPanel ? 0 : this.loop);
            const down = at(tile).y - at(selected).y;
            const along = way * dx + down * dy;
            const aside = Math.abs(way * dy) + Math.abs(down * dx);
            const score = along + aside * 2.5;
            if (along >= 0.4 && !(dy && aside > 1.6) && score < bestScore)
                [best, bestScore] = [tile, score];
        }
        if (best) {
            this.selected = best;
            if (!this.query && !inPanel)
                this._turn(best.group.index, best.x);
        } else if (dy < 0) {
            this.pin = this._aim();
            this.row = 'flaechen';
        }
        this._mark();
    }
}
