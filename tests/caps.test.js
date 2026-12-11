const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('../tools/load-game');

const TRIO = ['luck', 'dshot', 'sell'];
const hasTrio = perks => TRIO.every(s => perks.some(p => p.stat === s && !p.cursed));

test('no item ever rolls Luck, Double Shot and Sell together', () => {
    const g = loadGame();
    // Force the most extra lines possible so every combination gets a chance.
    g.run('LINE_ODDS.splice(0, 3, 0, 0, 1); KNIFE_LINE_ODDS.splice(0, 3, 0, 0, 1); state.ascensions = 3;');
    for (const slot of ['knife', 'gloves', 'pistol', 'charm']) {
        const id = g.run(`Object.values(ITEMS).find(it => it.slot === '${slot}' && it.rarity === 'legendary').id`);
        for (let i = 0; i < 400; i++) {
            const perks = JSON.parse(g.run(`JSON.stringify(rollGear(ITEMS['${id}'], 3).perks)`));
            assert.ok(!hasTrio(perks), `${slot} rolled all three: ${JSON.stringify(perks)}`);
            assert.ok(perks.every(p => PERK_OK(p)), `${slot} rolled a bad line: ${JSON.stringify(perks)}`);
            assert.strictEqual(new Set(perks.map(p => p.stat)).size, perks.length, 'repeated stat');
        }
    }
});
const PERK_OK = p => typeof p.stat === 'string' && typeof p.v === 'number';

test('pistols and gloves still get both other stats over many rolls (only the trio is blocked)', () => {
    const g = loadGame();
    g.run('LINE_ODDS.splice(0, 3, 0, 1, 0);');
    const id = g.run(`Object.values(ITEMS).find(it => it.slot === 'pistol' && it.rarity === 'legendary').id`);
    const seen = new Set();
    for (let i = 0; i < 600; i++) JSON.parse(g.run(`JSON.stringify(rollGear(ITEMS['${id}'], 2).perks)`)).forEach(p => seen.add(p.stat));
    assert.deepStrictEqual([...seen].sort(), ['dmg', 'dshot', 'luck', 'sell']);
});

test('an old save item with all three loses its least valuable extra line', () => {
    const g = loadGame();
    const pistol = g.run(`Object.values(ITEMS).find(it => it.slot === 'pistol' && it.rarity === 'legendary').id`);
    const charm = g.run(`Object.values(ITEMS).find(it => it.slot === 'charm' && it.rarity === 'legendary').id`);
    g.run(`applySave({ ascensions: 2, rebirths: 0, credits: 0, nextUid: 3, gear: [
        { uid: 1, id: '${pistol}', perks: [{ stat: 'dshot', v: 5, q: 0.4 }, { stat: 'luck', v: 0.1, q: 0.5 }, { stat: 'sell', v: 9, q: 0.4 }] },
        { uid: 2, id: '${charm}', perks: [{ stat: 'sell', v: 9, q: 0.4 }, { stat: 'dmg', v: 7, q: 0.2 }, { stat: 'dshot', v: 4, q: 0.2 }, { stat: 'luck', v: 0.1, q: 0.5 }] }
    ], equipped: { pistol: 1, charm: 2 } })`);
    const gear = JSON.parse(g.run('JSON.stringify(state.gear)'));
    assert.deepStrictEqual(gear[0].perks.map(p => p.stat), ['dshot', 'sell'], 'pistol keeps its Double Shot and the Sell line');
    assert.deepStrictEqual(gear[1].perks.map(p => p.stat), ['sell', 'dmg', 'luck'], 'charm drops Double Shot (worth least of the extras)');
    assert.strictEqual(g.run('state.equipped.pistol'), 1, 'still equipped');
});

test('a cursed line does not count toward the three', () => {
    const g = loadGame();
    const pistol = g.run(`Object.values(ITEMS).find(it => it.slot === 'pistol' && it.rarity === 'legendary').id`);
    g.run(`applySave({ ascensions: 3, rebirths: 0, credits: 0, nextUid: 2, gear: [
        { uid: 1, id: '${pistol}', perks: [{ stat: 'dshot', v: 5, q: 0.4 }, { stat: 'sell', v: 9, q: 0.4 }, { stat: 'luck', v: -0.1, q: 0, cursed: true }] }
    ] })`);
    assert.strictEqual(g.run('state.gear[0].perks.length'), 3);
});

const capsIn = (g, ascensions) => JSON.parse(g.run(`state.ascensions = ${ascensions}; JSON.stringify(statCaps())`));

test('stat caps: World 1 is +45% luck/sell and 25% double shot', () => {
    const g = loadGame();
    assert.deepStrictEqual(capsIn(g, 0), { luck: 1.45, sell: 1.45, dshot: 25 });
    assert.deepStrictEqual(capsIn(g, 1), { luck: 1.45, sell: 1.45, dshot: 25 });
});

test('stat caps rise in World 2 (+60% luck/sell, 30% double shot) and stay up in World 3', () => {
    const g = loadGame();
    assert.deepStrictEqual(capsIn(g, 2), { luck: 1.6, sell: 1.6, dshot: 30 });
    assert.deepStrictEqual(capsIn(g, 3), { luck: 1.6, sell: 1.6, dshot: 30 });
});

test('the same gear gives more luck, sell and double shot in World 2', () => {
    // Lines at 90%, not MAXED: MAXED lines raise the cap in World 2+ (tests/quench.test.js).
    const g = loadGame();
    const gear = [{ uid: 1, id: 'sunfire_charm', perks: [{ stat: 'sell', v: 80, q: 0.9 }] },
                  { uid: 2, id: 'solar_gloves', perks: [{ stat: 'luck', v: 0.8, q: 0.9 }] }];
    const read = asc => JSON.parse(g.run(`state.ascensions = ${asc}; state.gear = ${JSON.stringify(gear)};
        state.gear.forEach(x => { state.equipped[ITEMS[x.id].slot] = x.uid; }); recalcStats();
        JSON.stringify({ sell: stats.sell, luck: stats.luck })`));
    const w1 = read(1), w2 = read(2);
    assert.ok(w2.sell > w1.sell + 0.05, JSON.stringify([w1, w2]));
    assert.ok(w2.luck > w1.luck + 0.05, JSON.stringify([w1, w2]));
    assert.ok(w2.sell < 1.6 && w2.luck < 1.6);
    g.run(`state.gear = [{ uid: 3, id: Object.keys(ITEMS).find(id => ITEMS[id].slot === 'pistol' && ITEMS[id].rarity === 'legendary'), perks: [{ stat: 'dshot', v: 40, q: 0.9 }] }];
           state.equipped = { pistol: 3 }; state.ascensions = 1; recalcStats();`);
    assert.strictEqual(g.run('stats.dshot'), 25);
    g.run('state.ascensions = 2; recalcStats();');
    assert.strictEqual(g.run('stats.dshot'), 30);
});

test('gear tab shows each cap and explains it', () => {
    const g = loadGame();
    const html = g.run(`(() => { recalcStats(); const el = { innerHTML: '' }; renderGearTab(el); return el.innerHTML; })()`);
    assert.match(html, /max 1\.45x/);
    assert.match(html, /max \+45%/);
    assert.match(html, /max 25%/);
    assert.match(html, /Luck and Sell give less the closer you get to their max/);
    const w2 = g.run(`(() => { state.ascensions = 2; recalcStats(); const el = { innerHTML: '' }; renderGearTab(el); return el.innerHTML; })()`);
    assert.match(w2, /max 1\.60x/);
    assert.match(w2, /max \+60%/);
    assert.match(w2, /max 30%/);
});
