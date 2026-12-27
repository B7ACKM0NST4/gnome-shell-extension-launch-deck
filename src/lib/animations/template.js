// Template for a custom animation. Edit and save this file, then select it in the settings.
// The changed version applies the next time you open the settings and Launch Deck.
// To share it, just send this file. Check files from other people first: they run with your permissions.
export default {
    // Title and text in the settings
    name: 'My animation',
    description: 'The apps drop in from above.',

    // 'oeffnen' (opening): the apps appear. 'starten' (launching): the icon of an app moves to its workspace.
    when: 'oeffnen',

    // Each entry becomes a slider. 'dauer' (duration) is required and counts in milliseconds.
    options: [
        {key: 'dauer', name: 'Duration', note: 'In milliseconds', min: 200, max: 3000, step: 50, value: 900},
        {key: 'height', name: 'Drop height', note: 'In pixels', min: 50, max: 1000, step: 50, value: 400},
    ],

    // Optional: runs once per app, for example for random values. The result is passed to frame as "own".
    prepare(tile, scene) {
        return {delay: Math.random() * 0.4};
    },

    // Called for every frame. share runs from 0 (start) to 1 (end).
    // With 'oeffnen':
    //   tile:   x, y (distance to the center of the screen), row, away (columns to the center), index, count
    //   return: x, y (offset in pixels), scale, scaleX, scaleY, turn (degrees), opacity (0 to 1); anything missing stays normal
    // With 'starten' the first value is called path:
    //   path:   from {x, y}, to {x, y}, line (height of the line), hand (true: dropped with the mouse)
    //   return: x, y (position on the screen), scale, turn, opacity
    // scene: width, height, options (the values set by the user)
    frame(tile, share, scene, own) {
        const part = Math.max(0, Math.min(1, (share - own.delay) / 0.6));
        const rest = (1 - part) ** 3;
        return {y: -scene.options.height * rest, opacity: part};
    },
};
