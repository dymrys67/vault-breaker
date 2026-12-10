const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('../tools/load-game');

test('crate pulls never wait for the Okay button', () => {
    const g = loadGame();
    assert.ok(!/waitForOkay/.test(g.run('playSpin.toString()')), 'playSpin still waits for Okay');
});

test('special pulls close on their own, or on a click anywhere after a short delay', async () => {
    const g = loadGame();
    g.ctx.setTimeout = setTimeout;   // real timers for this test
    assert.ok(g.run('SPECIAL_HOLD') >= 2 && g.run('SPECIAL_HOLD') <= 4, 'special hold should be 2-4 seconds');
    // Clicking the overlay before the delay does nothing; after it, the hold ends.
    const done = g.run(`(() => {
        const overlay = { listeners: {}, addEventListener(t, f) { this.listeners[t] = f; }, removeEventListener(t) { delete this.listeners[t]; } };
        let ended = false;
        globalThis.__ov = overlay;
        waitForSpecial(overlay, 50, 20).then(() => { ended = true; });
        return () => ended;
    })()`);
    await new Promise(r => setTimeout(r, 5));
    g.run('__ov.listeners.pointerdown && __ov.listeners.pointerdown()');
    await new Promise(r => setTimeout(r, 1));
    assert.strictEqual(done(), false, 'a click before the delay should not skip');
    await new Promise(r => setTimeout(r, 25));
    g.run('__ov.listeners.pointerdown && __ov.listeners.pointerdown()');
    await new Promise(r => setTimeout(r, 1));
    assert.strictEqual(done(), true, 'a click after the delay should skip');
});

test('special pulls end by themselves', async () => {
    const g = loadGame();
    g.ctx.setTimeout = setTimeout;
    const done = g.run(`(() => {
        const overlay = { addEventListener() {}, removeEventListener() {} };
        let ended = false;
        waitForSpecial(overlay, 30, 10).then(() => { ended = true; });
        return () => ended;
    })()`);
    await new Promise(r => setTimeout(r, 60));
    assert.strictEqual(done(), true);
});
