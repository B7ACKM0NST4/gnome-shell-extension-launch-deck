// Die Nummern der Arbeitsflächen. Normalerweise zählen sie nach der Lage von 1 an.
// Auf Wunsch behält jede Fläche ihre Nummer, auch wenn sie verschoben wird; gespeichert werden sie der Lage nach.
import GLib from 'gi://GLib';

export class Numbers {
    constructor(settings) {
        this.settings = settings;
        this.kept = new Map(); // Arbeitsfläche → Nummer
        this.sync();
    }

    /** Nummer der Fläche an dieser Stelle (ab 0). */
    of(index) {
        const workspace = global.workspace_manager.get_workspace_by_index(index);
        return this.kept.get(workspace) ?? index + 1;
    }

    /** Stelle der Fläche mit dieser Nummer, -1: gibt es nicht. */
    find(number) {
        return this._workspaces().findIndex((_, index) => this.of(index) === number);
    }

    /** Vergibt Nummern an neue Flächen und speichert den Stand, etwa nach dem Verschieben. */
    sync() {
        const stored = this.settings.get_value('workspace-numbers').deepUnpack();
        if (!this.settings.get_boolean('keep-numbers')) {
            this.kept.clear();
            if (stored.length)
                this.settings.reset('workspace-numbers');
            return;
        }
        // Leer nach dem Start der Shell; ohne gespeicherte Nummern wurde zurückgesetzt
        const known = stored.length ? this.kept : new Map();
        const workspaces = this._workspaces();
        const used = new Set(workspaces.map(workspace => known.get(workspace)).filter(Boolean));
        const take = number => number > 0 && !used.has(number) && used.add(number) ? number : 0;
        const next = new Map(workspaces.map((workspace, index) => [workspace, known.get(workspace) ?? (known.size ? 0 : take(stored[index]))]));
        for (const [workspace, number] of next) {
            for (let free = 1; !number && !next.get(workspace); free++)
                next.set(workspace, take(free));
        }
        this.kept = next;
        const numbers = [...next.values()];
        if (numbers.join() !== stored.join())
            this.settings.set_value('workspace-numbers', new GLib.Variant('ai', numbers));
    }

    _workspaces() {
        const manager = global.workspace_manager;
        return Array.from({length: manager.n_workspaces}, (_, index) => manager.get_workspace_by_index(index));
    }
}
