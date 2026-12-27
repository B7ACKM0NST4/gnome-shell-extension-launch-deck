// Zeile im Einstellungsfenster für die Hintergrundfarbe eines Ordners: feste, gemerkte und neue eigene Farben.
import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gtk from 'gi://Gtk';
import {forgetColor, saveColor, savedColors} from './groups.js';
import {_, fill} from './i18n.js';
import {FOLDER_COLORS} from './style.js';

const styled = new Set();

/** Jede Farbe braucht ihre eigene CSS-Klasse. */
function styleClass(color) {
    const name = `ld-farbe-${color.slice(1).toLowerCase()}`;
    if (!styled.has(name)) {
        const provider = new Gtk.CssProvider();
        provider.load_from_string(`button.${name} { background: ${color}; color: white; }`);
        Gtk.StyleContext.add_provider_for_display(Gdk.Display.get_default(), provider, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);
        styled.add(name);
    }
    return name;
}

/** current: jetzige Farbe, leer für keine. changed(Farbe): nach einer Auswahl. */
export function colorRow(window, settings, current, changed) {
    const box = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 6, margin_top: 10, margin_bottom: 10, margin_start: 12, margin_end: 12});
    box.append(new Gtk.Label({label: _('Background color'), xalign: 0}));
    const list = new Gtk.FlowBox({selection_mode: Gtk.SelectionMode.NONE, min_children_per_line: 7, max_children_per_line: 12, column_spacing: 2, row_spacing: 4});
    box.append(list);

    const swatch = (name, color) => {
        const here = color === current;
        const widget = new Gtk.Button({tooltip_text: name, css_classes: ['circular'], valign: Gtk.Align.CENTER});
        if (here || !color)
            widget.icon_name = here ? 'object-select-symbolic' : 'edit-clear-symbolic';
        if (color)
            widget.add_css_class(styleClass(color));
        widget.update_property([Gtk.AccessibleProperty.LABEL], [here ? fill(_('{name}, selected'), {name}) : name]);
        widget.connect('clicked', () => here || changed(color));
        list.append(widget);
        return widget;
    };
    swatch(_('No color'), '');
    FOLDER_COLORS.forEach(([name, color]) => swatch(name, color));
    for (const color of savedColors(settings)) {
        const widget = swatch(fill(_('Custom color {color}, right-click removes it from the selection'), {color}), color);
        const right = new Gtk.GestureClick({button: Gdk.BUTTON_SECONDARY});
        right.connect('released', () => {
            forgetColor(settings, color);
            changed(current);
        });
        widget.add_controller(right);
    }

    const add = new Gtk.Button({icon_name: 'list-add-symbolic', tooltip_text: _('Choose and remember a custom color'), css_classes: ['circular'], valign: Gtk.Align.CENTER});
    add.connect('clicked', () => {
        const start = new Gdk.RGBA();
        start.parse(current || FOLDER_COLORS[5][1]);
        new Gtk.ColorDialog({title: _('Background color of the folder'), with_alpha: false}).choose_rgba(window, start, null, (dialog, result) => {
            let rgba;
            try {
                rgba = dialog.choose_rgba_finish(result);
            } catch {
                return; // abgebrochen
            }
            const color = `#${[rgba.red, rgba.green, rgba.blue].map(c => Math.round(c * 255).toString(16).padStart(2, '0')).join('')}`;
            saveColor(settings, color);
            changed(color);
        });
    });
    list.append(add);
    return new Adw.PreferencesRow({title: _('Background color'), child: box, activatable: false});
}
