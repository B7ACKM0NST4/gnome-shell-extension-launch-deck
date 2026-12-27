// Die Programme klappen von der Mitte nach außen nacheinander hoch.
import {_} from '../i18n.js';

export default {
    name: _('Flip up'),
    description: _('The apps flip up one after another, from the center outwards.'),
    when: 'oeffnen',
    options: [{key: 'dauer', name: _('Duration'), note: _('In milliseconds'), min: 200, max: 3000, step: 50, value: 850, marks: [[200, _('short')], [3000, _('long')]]}],
    frame(tile, share) {
        const delay = Math.min(0.62, 0.12 + tile.away * 0.03 + tile.row * 0.037);
        const part = Math.max(0, Math.min(1, (share - delay) / 0.38));
        const shown = 1 - (1 - part) ** 3;
        return {opacity: shown, y: 70 * (1 - shown), scaleY: 0.3 + 0.7 * shown};
    },
};
