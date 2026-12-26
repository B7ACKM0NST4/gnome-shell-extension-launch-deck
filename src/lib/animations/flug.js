// Das Symbol fliegt an der Leitung entlang zu seiner Arbeitsfläche.
export default {
    name: 'Symbol fliegt zur Arbeitsfläche',
    short: 'Symbolflug', // für den Tab
    description: 'Das Symbol folgt der Leitung vom Programm bis zu seiner Arbeitsfläche.',
    when: 'starten',
    options: [{key: 'dauer', name: 'Dauer', note: 'In Millisekunden, weniger ist schneller', min: 100, max: 2000, step: 20, value: 380, marks: [[100, 'schnell'], [2000, 'langsam']]}],
    frame({from, to, line, hand}, share) {
        const points = hand ? [[from.x, from.y, 1], [to.x, to.y, 0.3]] : [[from.x, from.y, 1], [from.x, line, 0.8], [to.x, line, 0.7], [to.x, to.y, 0.3]];
        const place = Math.min(share, 0.9999) * (points.length - 1);
        const leg = Math.floor(place), part = place - leg;
        const eased = part < 0.5 ? 2 * part * part : 1 - 2 * (1 - part) ** 2;
        const [x, y, scale] = points[leg].map((value, i) => value + (points[leg + 1][i] - value) * eased);
        return {x, y, scale};
    },
};
