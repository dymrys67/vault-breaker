// Lucky Gem: the AFK check. After a while of opening crates a gem spins and lands
// somewhere random; crates pause until you click it, and it pays a free spin.
const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('../tools/load-game');

// Pretend the player opens a crate every `gapSec` seconds for `minutes` minutes.
function play(g, minutes, gapSec) {
    g.run(`(() => { let t = 1e12; for (let i = 0; i <= ${minutes * 60 / gapSec}; i++) { gemTrack(t); t += ${gapSec * 1000}; } })()`);
}

test('no gem in the first 10 minutes of play', () => {
    const g = loadGame();
    play(g, 9.5, 20);
    assert.strictEqual(g.run('gem.pending'), false);
    assert.ok(g.run('gem.nextAt') >= 600 && g.run('gem.nextAt') <= 1200, 'due between 10 and 20 minutes');
});

test('the gem comes due after 10-20 minutes of play', () => {
    const g = loadGame();
    play(g, 21, 20);
    assert.strictEqual(g.run('gem.pending'), true);
});

test('long breaks do not count as playing', () => {
    const g = loadGame();
    play(g, 60, 300);   // one crate every 5 minutes for an hour
    assert.strictEqual(g.run('gem.pending'), false);
    assert.strictEqual(g.run('gem.activeSec'), 0);
});

test('while the gem is up, clicking the crate does nothing', () => {
    const g = loadGame();
    g.run('recalcStats(); gem.pending = true;');
    const before = g.run('JSON.stringify({ hp: state.hp, opened: state.stats.opened, credits: state.credits })');
    g.run('hitCrate({ clientX: 0, clientY: 0 }); hitCrate({ clientX: 0, clientY: 0 });');
    assert.strictEqual(g.run('JSON.stringify({ hp: state.hp, opened: state.stats.opened, credits: state.credits })'), before);
    assert.ok(g.run('gem.slot') >= 0, 'the gem is shown');
});

test('the gem lands in a random spot', () => {
    const g = loadGame();
    const slots = new Set();
    for (let i = 0; i < 60; i++) slots.add(g.run('gem.shown = false; gem.pending = true; showGem(); gem.slot'));
    assert.ok(slots.size >= 8, 'only landed on ' + [...slots]);
    assert.ok([...slots].every(s => s >= 0 && s < g.run('GEM_SLOTS')));
});

test('the gem cannot be clicked until its spin has landed', () => {
    const g = loadGame();
    g.run('recalcStats(); gem.pending = true; showGem();');
    assert.strictEqual(g.run('gemClick(gem.slot)'), false);
    assert.strictEqual(g.run('gem.pending'), true);
});

test('clicking the wrong spot does nothing', () => {
    const g = loadGame();
    g.run('recalcStats(); gem.pending = true; showGem(); gemLand();');
    assert.strictEqual(g.run('gemClick((gem.slot + 1) % GEM_SLOTS)'), false);
    assert.strictEqual(g.run('gem.pending'), true);
});

test('clicking the gem pays a free spin of your crate and starts the clock again', () => {
    const g = loadGame();
    const supply = g.run(`worldCrates().find(c => cratePrice(c) > 0).id`);
    // The spin animation itself needs a real page; here we only check what the gem paid.
    g.run('playSpin = () => {};');
    g.run(`recalcStats(); state.activeCrate = '${supply}'; state.credits = 1e9; state.settings.autoSell = {};
           setOpenAmount(1); gem.pending = true; gem.activeSec = 999; showGem(); gemLand();`);
    const credits = g.run('state.credits');
    assert.strictEqual(g.run('gemClick(gem.slot)'), true);
    assert.strictEqual(g.run('state.stats.opened'), 1, 'one crate opened');
    assert.strictEqual(g.run('state.credits'), credits, 'the spin was free');
    assert.strictEqual(g.run('gem.pending'), false);
    assert.strictEqual(g.run('gem.activeSec'), 0);
    assert.ok(g.run('gem.nextAt') >= 600 && g.run('gem.nextAt') <= 1200);
});
