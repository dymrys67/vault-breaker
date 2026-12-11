// Quenching (World 2+): spend Frost to push a locked item's stat line toward MAXED.
const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('../tools/load-game');

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg || ''} ${a} != ${b}`);
const force = (g, r) => g.run(`Math.random = () => ${r};`);

// A World 2 player with one locked Legendary item (uid 1) and plenty of Frost.
function world2({ slot = 'charm', perks = [{ stat: 'sell', v: 8, q: 0.3 }], keep = true, world = 2, rarity = 'legendary' } = {}) {
    const g = loadGame();
    g.run(`
        state.ascensions = ${world}; state.rebirths = 0;
        const it = Object.values(ITEMS).find(x => x.rarity === '${rarity}' && x.slot === '${slot}');
        state.gear = [{ uid: 1, id: it.id, perks: ${JSON.stringify(perks)}, keep: ${keep} }];
        state.nextUid = 2;
        state.equipped['${slot}'] = 1;
        state.frost = 1000;
        recalcStats();
    `);
    return g;
}
const line = (g, i = 0) => g.run(`state.gear[0].perks[${i}]`);

test('frost never drops in World 1 or from the free crate', () => {
    const g = world2();
    force(g, 0);
    assert.strictEqual(g.run('dropExtras(worldCrates()[0]).frost'), 0, 'free crate in W2');
    g.run('state.ascensions = 1;');
    assert.strictEqual(g.run('dropExtras(worldCrates().find(c => cratePrice(c) > 0)).frost'), 0, 'paid crate in W1');
});

test('frost drops from paid crates in World 2+, more from pricier ones', () => {
    for (const w of [2, 3]) {
        const g = world2({ world: w });
        force(g, 0);
        const cheap = g.run('dropExtras(worldCrates().find(c => cratePrice(c) > 0)).frost');
        const top = g.run('dropExtras(worldCrates()[worldCrates().length - 1]).frost');
        assert.ok(cheap > 0, `world ${w} cheap ${cheap}`);
        assert.ok(top > cheap, `world ${w} top ${top} vs ${cheap}`);
    }
});

test('frost survives rebirth and ascension', () => {
    const g = world2();
    g.run('state.frost = 77; state.credits = rebirthCost(); doRebirth();');
    assert.strictEqual(g.run('state.rebirths'), 1);
    assert.strictEqual(g.run('state.frost'), 77);
    g.run('state.rebirths = MAX_REBIRTHS; state.credits = rebirthCost(); doAscend();');
    assert.strictEqual(g.run('state.ascensions'), 3);
    assert.strictEqual(g.run('state.frost'), 77);
});

test('a quench raises q toward 1 and spends frost', () => {
    const g = world2();
    const cost = g.run('quenchCost(0.3)');
    force(g, 0.99);
    assert.strictEqual(g.run('quenchGear(1, 0)'), 'quench');
    const p = line(g);
    near(p.q, 0.3 + 0.7 * (0.25 + 0.15 * 0.99), 'q');
    assert.strictEqual(g.run('state.frost'), 1000 - cost);
    const [lo, hi] = g.run('perkRange(state.gear[0], "sell")');
    assert.strictEqual(p.v, g.run(`roundPerk('sell', 8 + (${hi} - ${lo}) * (${p.q} - 0.3))`), 'v moves by the change in q');
});

test("a knife's main line uses the 1.5x range", () => {
    const g = world2({ slot: 'knife', perks: [{ stat: 'dmg', v: 1, q: 0.2 }] });
    assert.strictEqual(g.run('SLOT_PERK.knife'), 'dmg');
    force(g, 0.99);
    assert.strictEqual(g.run('quenchGear(1, 0)'), 'quench');
    const p = line(g);
    const [lo, hi] = g.run('perkRange(state.gear[0], "dmg")');
    const plainHi = g.run('PERK_RANGES[ITEMS[state.gear[0].id].rarity].dmg[1]');
    near(hi, plainHi * g.run('KNIFE_PERK_MULT'), 'range is 1.5x');
    assert.strictEqual(p.v, g.run(`roundPerk('dmg', 1 + (${hi} - ${lo}) * (${p.q} - 0.2))`));
});

test('a line near the top snaps to MAXED', () => {
    const g = world2({ perks: [{ stat: 'sell', v: 8, q: 0.98 }] });
    force(g, 0.99);
    assert.strictEqual(g.run('quenchGear(1, 0)'), 'quench');
    assert.strictEqual(line(g).q, 1);
});

test("MAXED or blessed lines can't be quenched", () => {
    for (const q of [1, 1.07]) {
        const g = world2({ perks: [{ stat: 'sell', v: 8, q }] });
        force(g, 0.99);
        assert.strictEqual(g.run('canQuench(state.gear[0], 0)'), false, 'q ' + q);
        assert.strictEqual(g.run('quenchGear(1, 0)'), null);
        assert.strictEqual(line(g).q, q);
        assert.strictEqual(g.run('state.frost'), 1000);
    }
});

test('a crack lowers q a little and keeps the item', () => {
    const g = world2({ perks: [{ stat: 'sell', v: 8, q: 0.5 }, { stat: 'luck', v: 0.05, q: 0.4 }] });
    force(g, 0);
    assert.strictEqual(g.run('quenchGear(1, 0)'), 'crack');
    near(line(g).q, 0.5 - 0.05, 'loss at r=0 is the low end');
    assert.strictEqual(g.run('state.gear.length'), 1);
    assert.strictEqual(g.run('state.gear[0].perks.length'), 2);
    const low = world2({ perks: [{ stat: 'sell', v: 1, q: 0.02 }] });
    force(low, 0);
    assert.strictEqual(low.run('quenchGear(1, 0)'), 'crack');
    assert.strictEqual(line(low).q, 0);
    assert.ok(line(low).v >= 0);
});

test('cost and crack chance rise with quality', () => {
    const g = loadGame();
    assert.ok(g.run('quenchCost(0.9) > quenchCost(0.1)'));
    const ratio = g.run('quenchCost(1) / quenchCost(0)');
    assert.ok(ratio >= 6.5 && ratio <= 7.5, 'ratio ' + ratio);
    near(g.run('crackChance(0)'), 0.10);
    near(g.run('crackChance(1)'), 0.40);
    assert.ok(g.run('crackChance(0.5) > crackChance(0.2)'));
});

test("can't quench without enough frost", () => {
    const g = world2();
    g.run('state.frost = 0;');
    force(g, 0.99);
    assert.strictEqual(g.run('quenchGear(1, 0)'), null);
    assert.strictEqual(line(g).q, 0.3);
});

test('blocked cases', () => {
    const blocked = (g, why) => assert.strictEqual(g.run('canQuench(state.gear[0], 0)'), false, why);
    blocked(world2({ world: 1 }), 'World 1');
    blocked(world2({ keep: false }), 'unlocked');
    blocked(world2({ rarity: 'epic' }), 'epic');
    blocked(world2({ perks: [{ stat: 'sell', v: -2, q: 0, cursed: true }] }), 'cursed line');
    const flagged = world2(); flagged.run('state.gear[0].reflected = true;'); blocked(flagged, 'reflected');
    const starred = world2(); starred.run('state.gear[0].stars = 2;'); blocked(starred, 'old save with stars');
    blocked(world2({ perks: [{ stat: 'sell', v: 8, q: 0.3 }, { stat: 'luck', v: -0.05, q: 0, cursed: true }] }), 'old save with a curse');
    // Bound but not kept: it sells for $0 but is wiped at the next rebirth, so no quenching.
    const bound = world2({ keep: false }); bound.run('state.gear[0].bound = true;'); blocked(bound, 'bound, not kept');
});

test('reflecting marks the item', () => {
    for (const [r, wards] of [[0, 0], [0.85, 0], [0.999, 1]]) {   // bless, curse, warded
        const g = world2({ world: 3 });
        g.run(`state.dust = REFLECT_COST * 3; state.wards = ${wards};`);
        force(g, r);
        assert.ok(g.run('reflectGear(1)'), 'r ' + r);
        assert.strictEqual(g.run('state.gear[0].reflected'), true, 'r ' + r);
    }
});

test('caps still hold after heavy quenching', () => {
    const g = loadGame();
    g.run(`
        state.ascensions = 2;
        state.gear = []; let uid = 1;
        ['knife', 'gloves', 'pistol', 'charm'].forEach(slot => {
            const it = Object.values(ITEMS).find(x => x.rarity === 'legendary' && x.slot === slot);
            const gr = { uid, id: it.id, keep: true, perks: [] };
            // Real rolls at 10%: value = lo + (hi - lo) * 0.1.
            gr.perks = ['sell', 'luck'].map(stat => { const [lo, hi] = perkRange(gr, stat); return { stat, v: roundPerk(stat, lo + (hi - lo) * 0.1), q: 0.1 }; });
            state.gear.push(gr);
            state.equipped[slot] = uid++;
        });
        state.frost = 1e9;
        Math.random = () => 0.99;
        for (let n = 0; n < 40; n++) state.gear.forEach(gr => [0, 1].forEach(i => quenchGear(gr.uid, i)));
        recalcStats();
    `);
    assert.ok(g.run('state.gear.every(gr => gr.perks.every(p => p.q === 1))'), 'all MAXED');
    // 4 MAXED sell lines and 4 MAXED luck lines raise both caps by 4 steps, and totals stay under them.
    near(g.run('statCaps().sell'), 1 + 0.60 + 4 * g.run('CAP_RAISE.sell'), 'raised sell cap');
    near(g.run('statCaps().luck'), 1 + 0.60 + 4 * g.run('CAP_RAISE.luck'), 'raised luck cap');
    assert.ok(g.run('stats.sell <= statCaps().sell + 1e-9'), 'sell ' + g.run('stats.sell'));
    assert.ok(g.run('stats.luck <= statCaps().luck + 1e-9'), 'luck ' + g.run('stats.luck'));
});

test('bad saved frost loads as 0', () => {
    for (const bad of [-5, '"x"']) {
        const g = loadGame();
        g.run(`applySave(Object.assign(JSON.parse(JSON.stringify(state)), { frost: ${bad} }))`);
        assert.strictEqual(g.run('state.frost'), 0, 'frost ' + bad);
    }
    const g = loadGame();
    g.run(`applySave(Object.assign(JSON.parse(JSON.stringify(state)), { frost: 42 }))`);
    assert.strictEqual(g.run('state.frost'), 42);
});

test('gear card shows a quench button only where it can be used', () => {
    const html = g => { const el = g.run('document.createElement("div")'); g.ctx.__el = el; g.run('renderGearTab(__el)'); return el.innerHTML; };
    const g = world2({ perks: [{ stat: 'sell', v: 8, q: 0.3 }, { stat: 'luck', v: 0.2, q: 1 }] });
    const h = html(g);
    assert.strictEqual(h.split('quenchClick(1, 0)').length - 1, 1, 'one button on the 30% line');
    assert.ok(!h.includes('quenchClick(1, 1)'), 'none on the MAXED line');
    assert.ok(!html(world2({ world: 1 })).includes('quenchClick('), 'none in World 1');
    assert.ok(!html(world2({ keep: false })).includes('quenchClick('), 'none on unlocked gear');
});

test('drops popup lists frost', () => {
    const g = loadGame();
    g.run('showDrops({ dust: 0, wards: 0, frost: 3 })');
    assert.ok(g.run('document.getElementById("spin-drop").innerHTML').includes('+3 Frost'));
});

test('World 2 description mentions quenching', () => {
    assert.ok(/quench/i.test(loadGame().run('WORLDS[1].desc')));
});

// Equips one Legendary of each slot (uids 1-4) with the given perks, in World w.
function equipAll(w, perksBySlot) {
    const g = loadGame();
    g.run(`
        state.ascensions = ${w}; state.gear = []; let uid = 1;
        const want = ${JSON.stringify(perksBySlot)};
        ['knife', 'gloves', 'pistol', 'charm'].forEach(slot => {
            const it = Object.values(ITEMS).find(x => x.rarity === 'legendary' && x.slot === slot);
            const gr = { uid, id: it.id, keep: true, perks: want[slot] || [] };
            // v: 'top' -> the real top of this item's range for that stat.
            gr.perks.forEach(p => { if (p.v === 'top') p.v = roundPerk(p.stat, perkRange(gr, p.stat)[1]); });
            state.gear.push(gr);
            state.equipped[slot] = uid++;
        });
        recalcStats();
    `);
    return g;
}
const M = (stat, extra = {}) => Object.assign({ stat, v: 'top', q: 1 }, extra);

test('each MAXED equipped line raises its stat cap in World 2+', () => {
    const g = equipAll(2, { gloves: [M('luck')], charm: [M('sell')], pistol: [M('dshot')] });
    const c = g.run('CAP_RAISE');
    assert.ok(c.luck > 0 && c.sell > 0 && c.dshot > 0);
    assert.deepStrictEqual(JSON.parse(g.run('JSON.stringify(statCaps())')),
        { luck: +(1.6 + c.luck).toFixed(10), sell: +(1.6 + c.sell).toFixed(10), dshot: 30 + c.dshot });
});

test('stats can actually reach past the old cap with MAXED lines', () => {
    // Huge raw sell: without the raise it would sit just under +60%.
    const g = equipAll(2, { knife: [M('sell', { v: 500 })], gloves: [M('sell', { v: 500 })], pistol: [M('sell', { v: 500 })], charm: [M('sell', { v: 500 })] });
    assert.ok(g.run('stats.sell > 1.6'), 'sell ' + g.run('stats.sell'));
});

test("what doesn't raise the cap", () => {
    const base = { luck: 1.6, sell: 1.6, dshot: 30 };
    const caps = g => JSON.parse(g.run('JSON.stringify(statCaps())'));
    assert.deepStrictEqual(caps(equipAll(2, { gloves: [{ stat: 'luck', v: 1, q: 0.99 }] })), base, 'not quite MAXED');
    assert.deepStrictEqual(caps(equipAll(2, { knife: [M('dmg')] })), base, 'damage has no cap');
    assert.deepStrictEqual(caps(equipAll(2, { gloves: [M('luck', { cursed: true, v: -1 })] })), base, 'cursed');
    assert.deepStrictEqual(caps(equipAll(1, { gloves: [M('luck')] })), { luck: 1.45, sell: 1.45, dshot: 25 }, 'World 1 never moves');
    const g = equipAll(2, { gloves: [M('luck')] });
    g.run('state.equipped.gloves = null; recalcStats();');
    assert.deepStrictEqual(caps(g), base, 'only equipped gear counts');
});

test('a blessed line past MAXED counts like a MAXED one', () => {
    const g = equipAll(3, { gloves: [M('luck', { q: 1.08 })] });
    near(g.run('statCaps().luck'), 1.6 + g.run('CAP_RAISE.luck'));
});

test('Gear tab explains that MAXED lines raise the max (World 2+ only)', () => {
    const html = w => { const g = equipAll(w, { gloves: [M('luck')] }); const el = g.run('document.createElement("div")'); g.ctx.__el = el; g.run('renderGearTab(__el)'); return el.innerHTML; };
    assert.ok(/MAXED line on equipped gear raises/.test(html(2)));
    assert.ok(html(2).includes('max 1.65x'), 'raised luck max shown');
    assert.ok(!/MAXED line on equipped gear raises/.test(html(1)));
});

// Old saves: the Worlds migration cut every perk's value to 10% but kept its roll %.
const fs = require('fs');
const path = require('path');
const OLD = fs.readFileSync(path.join(__dirname, 'fixtures', 'v0067-save.json'), 'utf8');
function oldSaveInWorld2() {
    const g = loadGame();
    g.run(`applySave(${OLD}); state.ascensions = 2; state.frost = 1e6;
           state.gear.forEach(x => { x.keep = true; state.equipped[ITEMS[x.id].slot] = x.uid; }); recalcStats();`);
    return g;
}

test('quenching an old migrated item keeps its 10% cut', () => {
    const g = oldSaveInWorld2();
    const pistol = () => g.run('state.gear.find(x => x.uid === 7).perks[0]');
    const before = pistol();
    assert.strictEqual(before.v, 4);
    assert.strictEqual(before.q, 0);
    const [lo, hi] = g.run('perkRange(state.gear.find(x => x.uid === 7), "dshot")');
    force(g, 0.99);
    assert.strictEqual(g.run('quenchGear(7, 0)'), 'quench');
    const after = pistol();
    assert.strictEqual(after.v, g.run(`roundPerk('dshot', 4 + (${hi} - ${lo}) * ${after.q})`));
    assert.ok(after.v < lo, `stays far under a fresh roll: ${after.v} vs ${lo}`);
    // A crack takes away only what it costs in q, too.
    g.run('state.gear.find(x => x.uid === 7).perks[0].q = 0.5;');
    const v0 = pistol().v;
    force(g, 0);
    assert.strictEqual(g.run('quenchGear(7, 0)'), 'crack');
    assert.strictEqual(pistol().v, g.run(`roundPerk('dshot', ${v0} - (${hi} - ${lo}) * 0.05)`));
});

test("old migrated 'MAXED' lines at 10% value don't raise caps", () => {
    const g = oldSaveInWorld2();
    // The knife's lines and the gloves' luck line are q 1 but cut to 10%.
    assert.deepStrictEqual(JSON.parse(g.run('JSON.stringify(statCaps())')), { luck: 1.6, sell: 1.6, dshot: 30 });
});
