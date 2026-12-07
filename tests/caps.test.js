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

test('stat caps are reported for the screen', () => {
    const g = loadGame();
    const c = JSON.parse(g.run('JSON.stringify(statCaps())'));
    assert.strictEqual(c.luck, 1 + g.run('LUCK_CAP'));
    assert.strictEqual(c.sell, 1 + g.run('SELL_CAP'));
    assert.strictEqual(c.dshot, g.run('DSHOT_CAP'));
});

test('gear tab shows each cap and explains it', () => {
    const g = loadGame();
    const html = g.run(`(() => { recalcStats(); const el = { innerHTML: '' }; renderGearTab(el); return el.innerHTML; })()`);
    assert.match(html, /max 1\.45x/);
    assert.match(html, /max \+45%/);
    assert.match(html, /max 25%/);
    assert.match(html, /Luck and Sell give less the closer you get to their max/);
});
