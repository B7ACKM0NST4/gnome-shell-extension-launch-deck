// Spielt eine Animation nach der Systemuhr ab. Die Animation rechnet nur, bewegt wird hier.
// So endet jede sauber, auch wenn eine eigene Datei einen Fehler hat.
import GLib from 'gi://GLib';

const STILL = {x: 0, y: 0, scale: 1, turn: 0, opacity: 1};

export class Player {
    /**
     * chosen: {id, animation, options}. parts: [{actor, info}], info geht an die Animation.
     * place(actor, x, y): setzt die Lage. time: Dauer in Millisekunden. done: nach dem Ende.
     */
    constructor({animation, options}, parts, {width, height, time = options.dauer, place, done = null}) {
        Object.assign(this, {animation, time, place, done, scene: {width, height, options}, start: null});
        this.parts = parts;
        this._guard(() => parts.forEach(part => (part.own = animation.prepare?.(part.info, this.scene))));
    }

    /** Setzt alles auf den Stand der Uhr. Gibt false zurück, wenn die Animation zu Ende ist. */
    step() {
        const now = GLib.get_monotonic_time() / 1000;
        this.start ??= now;
        const share = (now - this.start) / this.time;
        const running = !this.failed && share < 1 && this._guard(() => this.parts.forEach(({actor, info, own}) => {
            const state = {...STILL, ...this.animation.frame(info, share, this.scene, own)};
            const {x, y, scale, scaleX = scale, scaleY = scale, turn, opacity} = state;
            if (![x, y, scaleX, scaleY, turn, opacity].every(Number.isFinite))
                throw new Error('frame liefert keine Zahl');
            this.place(actor, x, y);
            actor.set({scale_x: scaleX, scale_y: scaleY, rotation_angle_z: turn, opacity: Math.round(255 * Math.max(0, Math.min(1, opacity)))});
        }));
        return running;
    }

    _guard(action) {
        try {
            action();
            return true;
        } catch (error) {
            this.failed = true;
            console.warn(`Launch Deck: Die Animation „${this.animation.name}“ hat einen Fehler: ${error}\n${error.stack ?? ''}`);
            return false;
        }
    }

    /** Bringt alles sofort in den normalen Zustand. */
    reset() {
        for (const {actor} of this.parts) {
            this.place(actor, 0, 0);
            actor.set({scale_x: 1, scale_y: 1, rotation_angle_z: 0, opacity: 255});
        }
    }
}
