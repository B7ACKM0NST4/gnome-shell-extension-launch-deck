// Die Programme wirbeln wild durcheinander und finden dann ihren Platz.
const between = (a, b) => a + (b - a) * Math.random();
const either = () => Math.random() < 0.5 ? -1 : 1;
const smooth = share => share * share * (3 - 2 * share);

export default {
    name: 'Durcheinanderwürfeln',
    description: 'Die Programme wirbeln über den Bildschirm und finden dann ihren Platz.',
    when: 'oeffnen',
    options: [
        {key: 'dauer', name: 'Dauer', note: 'In Millisekunden', min: 400, max: 4000, step: 100, value: 1400, marks: [[400, 'kurz'], [4000, 'lang']]},
        {key: 'streuung', name: 'Streuung', note: 'Wie weit die Programme herumfliegen', min: 10, max: 100, step: 5, value: 80, marks: [[10, 'wenig'], [100, 'ganzer Bildschirm']]},
        {key: 'drehung', name: 'Drehung', note: 'Wie stark sie sich dabei drehen', min: 0, max: 100, step: 5, value: 50, marks: [[0, 'keine'], [100, 'wild']]},
    ],
    prepare(tile, {width, height, options}) {
        const pull = options.streuung / 100;
        return {
            pull, wide: width * between(0.15, 0.48) * pull, high: height * between(0.12, 0.45) * pull,
            // Eigenes Tempo je Richtung, dadurch kreuzen sich die Wege statt gemeinsam zu kreisen
            phaseX: between(0, 2 * Math.PI), phaseY: between(0, 2 * Math.PI), speedX: either() * between(3, 8), speedY: either() * between(3, 8),
            turns: either() * between(0.4, 1) * options.drehung * 7.2,
            late: between(0, 0.22), // nicht alle landen gleichzeitig
        };
    },
    frame(tile, share, scene, own) {
        // Erst wirbeln, dann ab gut einem Drittel zum eigenen Platz
        const loose = 1 - smooth(Math.max(0, Math.min(1, (share - 0.3 - own.late) / 0.48)));
        return {
            opacity: Math.min(1, share / 0.12),
            x: loose * (own.wide * Math.cos(own.phaseX + own.speedX * share) - tile.x * own.pull),
            y: loose * (own.high * Math.sin(own.phaseY + own.speedY * share) - tile.y * own.pull),
            turn: loose * own.turns,
        };
    },
};
