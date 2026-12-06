const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('../tools/load-game');

test('loads the game', () => {
    const g = loadGame();
    assert.strictEqual(typeof g.run('VERSION'), 'string');
    assert.ok(g.run('CRATES.length') > 0);
});

test('state is reachable', () => {
    const g = loadGame();
    assert.strictEqual(g.run('state.credits = 5; state.credits'), 5);
});

test('two loads are isolated', () => {
    const a = loadGame();
    const b = loadGame();
    a.run('state.credits = 123');
    assert.strictEqual(b.run('state.credits'), 0);
});

test('every tab renders', () => {
    const g = loadGame();
    g.run(`applySave(${require('fs').readFileSync(require('path').join(__dirname, 'fixtures', 'v0067-save.json'), 'utf8')})`);
    const tabs = g.run('TABS.map(t => t.id)');
    for (const id of tabs) g.run(`refreshAll(); switchTab(${JSON.stringify(id)});`);
});

test('rollGear works', () => {
    const g = loadGame();
    assert.ok(g.run('recalcStats(); rollGear(ITEMS.graffiti_butterfly).perks.length') >= 1);
});
