const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('../tools/load-game');

function equip(g, gear) {
    g.run(`state.gear = ${JSON.stringify(gear)};
           state.gear.forEach(x => { state.equipped[ITEMS[x.id].slot] = x.uid; });
           recalcStats();`);
}

test('softCap is monotone and bounded', () => {
    const g = loadGame();
    const vals = g.run(`[0, 0.5, 1, 3, 10].map(x => softCap(x, 1.5))`);
    for (let i = 1; i < vals.length; i++) assert.ok(vals[i] > vals[i - 1], 'not increasing at ' + i);
    vals.forEach(v => assert.ok(v < 1.5, 'exceeds cap: ' + v));
});

test('huge sell is capped', () => {
    const g = loadGame();
    equip(g, [{ uid: 1, id: 'sunfire_charm', perks: [{ stat: 'sell', v: 500, q: 1 }] }]);
    assert.ok(g.run('stats.sell < statCaps().sell'), 'sell ' + g.run('stats.sell'));
});

test('huge luck is capped', () => {
    const g = loadGame();
    equip(g, [{ uid: 1, id: 'solar_gloves', perks: [{ stat: 'luck', v: 9, q: 1 }] }]);
    assert.ok(g.run('stats.luck < statCaps().luck'), 'luck ' + g.run('stats.luck'));
});

test('luck/sell never below 0.5', () => {
    const g = loadGame();
    equip(g, [{ uid: 1, id: 'sunfire_charm', perks: [{ stat: 'sell', v: -900, q: 0, cursed: true }, { stat: 'luck', v: -9, q: 0, cursed: true }] }]);
    assert.ok(g.run('stats.sell') >= 0.5, 'sell ' + g.run('stats.sell'));
    assert.ok(g.run('stats.luck') >= 0.5, 'luck ' + g.run('stats.luck'));
});
