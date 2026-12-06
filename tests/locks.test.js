const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('../tools/load-game');

// An A1 R5 player with enough money to ascend: one locked knife (equipped)
// and one unlocked charm.
function readyToAscend() {
    const g = loadGame();
    g.run(`
        state.ascensions = 1; state.rebirths = 5;
        state.gear = [
            { uid: 1, id: 'phoenix_butterfly', perks: [{ stat: 'dmg', v: 150, q: 0.2 }, { stat: 'sell', v: 110, q: 0.2 }], keep: true, bound: true },
            { uid: 2, id: 'sunfire_charm', perks: [{ stat: 'sell', v: 40, q: 0.3 }] }
        ];
        state.nextUid = 3;
        state.equipped.knife = 1; state.equipped.charm = 2;
        state.credits = rebirthCost();
        recalcStats();
    `);
    return g;
}

test('ascend keeps locked', () => {
    const g = readyToAscend();
    g.run('doAscend()');
    assert.strictEqual(g.run('state.ascensions'), 2);
    assert.strictEqual(g.run('JSON.stringify(state.gear.map(x => x.uid))'), '[1]');
});

test('locked stays equipped', () => {
    const g = readyToAscend();
    g.run('doAscend()');
    assert.strictEqual(g.run('state.equipped.knife'), 1);
    assert.strictEqual(g.run('state.equipped.charm'), null);
});

test('slots never shrink', () => {
    const g = readyToAscend();
    assert.strictEqual(g.run('keepSlots()'), 4);
    g.run('doAscend()');
    assert.strictEqual(g.run('state.rebirths'), 0);
    assert.strictEqual(g.run('keepSlots()'), 4);
});

test('locked gear still sells for $0 after ascending', () => {
    const g = readyToAscend();
    g.run('doAscend()');
    assert.strictEqual(g.run('sellPrice(ITEMS.phoenix_butterfly, state.gear[0])'), 0);
});

test('ascend blocked while spinning', () => {
    const g = readyToAscend();
    assert.strictEqual(g.run('spinning = true; doAscend(); state.ascensions'), 1);
});

test('ascend blocked while answering a study question', () => {
    const g = readyToAscend();
    assert.strictEqual(g.run('answering = true; doAscend(); state.ascensions'), 1);
});

test('ascend keeps only locked gear, never more than the lock slots', () => {
    const g = loadGame();
    g.run(`
        state.ascensions = 1; state.rebirths = 5;
        const ids = ['phoenix_butterfly', 'solar_gloves', 'phoenix_pistol', 'sunfire_charm'];
        state.gear = [];
        for (let i = 0; i < 4; i++) state.gear.push({ uid: i + 1, id: ids[i], perks: [{ stat: 'dmg', v: 1, q: 0.1 }], keep: true, bound: true });
        for (let i = 0; i < 3; i++) state.gear.push({ uid: i + 5, id: ids[i], perks: [{ stat: 'dmg', v: 1, q: 0.1 }], keep: false, bound: true });
        state.nextUid = 8;
        state.credits = rebirthCost();
        doAscend();
    `);
    assert.strictEqual(g.run('state.ascensions'), 2);
    assert.strictEqual(g.run('JSON.stringify(state.gear.map(x => x.uid))'), '[1,2,3,4]');
    assert.ok(g.run('keptCount() <= keepSlots()'));
});
