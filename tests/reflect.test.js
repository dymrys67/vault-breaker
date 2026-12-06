const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('../tools/load-game');

// A World 3 player with one equipped Legendary charm (uid 1) and enough dust.
function world3(perks = [{ stat: 'sell', v: 8, q: 0.3 }]) {
    const g = loadGame();
    g.run(`
        state.ascensions = 3; state.rebirths = 0;
        const charm = Object.values(ITEMS).find(it => it.rarity === 'legendary' && it.slot === 'charm');
        state.gear = [{ uid: 1, id: charm.id, perks: ${JSON.stringify(perks)} }];
        state.nextUid = 2;
        state.equipped.charm = 1;
        state.dust = REFLECT_COST * 10; state.wards = 0;
        recalcStats();
    `);
    return g;
}
const force = (g, r) => g.run(`Math.random = () => ${r};`);

test('odds table', () => {
    const g = loadGame();
    const rows = JSON.parse(g.run('JSON.stringify([0, 5, 9].map(reflectOdds))'));
    assert.deepStrictEqual(rows.map(o => [o.bless, o.curse, o.shatter].map(x => Math.round(x * 100) / 100)),
        [[0.80, 0.18, 0.02], [0.45, 0.40, 0.15], [0.25, 0.45, 0.30]]);
    for (let s = 0; s <= 10; s++) {
        const o = JSON.parse(g.run(`JSON.stringify(reflectOdds(${s}))`));
        assert.ok(Math.abs(o.bless + o.curse + o.shatter - 1) < 1e-9, 'row ' + s);
    }
    const mid = JSON.parse(g.run('JSON.stringify(reflectOdds(2))'));
    assert.ok(mid.bless < 0.80 && mid.bless > 0.45, 'interpolated');
});

test('locked before World 3', () => {
    const g = world3();
    g.run('state.ascensions = 2;');
    const before = g.run('state.dust');
    assert.strictEqual(g.run('reflectGear(1)'), null);
    assert.strictEqual(g.run('state.dust'), before);
});

test('needs enough dust and a Legendary+ item', () => {
    const g = world3();
    g.run('state.dust = REFLECT_COST - 1;');
    assert.strictEqual(g.run('reflectGear(1)'), null);
    g.run(`state.dust = REFLECT_COST * 2;
           const epic = Object.values(ITEMS).find(it => it.rarity === 'epic');
           state.gear.push({ uid: 9, id: epic.id, perks: [] });`);
    assert.strictEqual(g.run('reflectGear(9)'), null);
});

test('bless adds a star and spends dust', () => {
    const g = world3();
    force(g, 0.01);
    const before = g.run('state.dust');
    assert.strictEqual(g.run('reflectGear(1)'), 'bless');
    assert.strictEqual(g.run('state.gear[0].stars'), 1);
    assert.ok(g.run('state.gear[0].perks[0].v') > 8, 'line improved');
    assert.strictEqual(g.run('state.dust'), before - g.run('REFLECT_COST'));
});

test('bless removes curse first', () => {
    const g = world3([{ stat: 'sell', v: 8, q: 0.3 }, { stat: 'dmg', v: -3, q: 0, cursed: true }]);
    force(g, 0.01);
    assert.strictEqual(g.run('reflectGear(1)'), 'bless');
    assert.strictEqual(g.run('state.gear[0].perks.some(p => p.cursed)'), false);
    assert.strictEqual(g.run('state.gear[0].perks[0].v'), 8);
    assert.strictEqual(g.run('state.gear[0].stars'), 1);
});

test('curse adds a cursed line or lowers one, never below 0', () => {
    const g = world3();
    for (let i = 0; i < 40; i++) {
        g.run(`state.gear[0].stars = 0; state.dust = REFLECT_COST; Math.random = (() => { let n = 0; return () => n++ === 0 ? 0.85 : ${(i % 10) / 10 + 0.05}; })();`);
        assert.strictEqual(g.run('reflectGear(1)'), 'curse');
    }
    const perks = JSON.parse(g.run('JSON.stringify(state.gear[0].perks)'));
    perks.filter(p => !p.cursed).forEach(p => assert.ok(p.v >= 0, 'line below 0'));
    perks.filter(p => p.cursed).forEach(p => assert.ok(p.v < 0, 'curse not negative'));
    const stats = perks.map(p => p.stat + (p.cursed ? '!' : ''));
    assert.strictEqual(new Set(stats).size, stats.length, 'two curses on one stat');
});

test('shatter clears equipped', () => {
    const g = world3();
    assert.ok(g.run('stats.sell') > 1);
    force(g, 0.999);
    assert.strictEqual(g.run('reflectGear(1)'), 'shatter');
    assert.strictEqual(g.run('state.gear.length'), 0);
    assert.strictEqual(g.run('state.equipped.charm'), null);
    assert.strictEqual(g.run('stats.bonus.sell'), 0);
});

test('ward saves', () => {
    const g = world3();
    g.run('state.wards = 1;');
    force(g, 0.999);
    assert.strictEqual(g.run('reflectGear(1)'), 'warded');
    assert.strictEqual(g.run('state.gear.length'), 1);
    assert.strictEqual(g.run('state.wards'), 0);
});

test('junk refund below cost', () => {
    const g = world3([{ stat: 'sell', v: 8, q: 0.33 }]);
    assert.ok(g.run('shatterRefund(state.gear[0])') < 0.2 * g.run('REFLECT_COST'));
});

test('sell outranks luck, double shot and damage', () => {
    const g = loadGame();
    const refund = stat => g.run(`shatterRefund({ uid: 1, id: 'phoenix_butterfly', stars: 0, perks: [{ stat: '${stat}', v: 1, q: 0.9 }] })`);
    assert.ok(refund('sell') > refund('luck'));
    assert.ok(refund('luck') > refund('dshot'));
    assert.ok(refund('dshot') > refund('dmg'));
});

test('better rolls, rarity and stars refund more; curses refund nothing', () => {
    const g = loadGame();
    const r = (id, q, stars, cursed = false) => g.run(`shatterRefund({ uid: 1, id: '${id}', stars: ${stars},
        perks: [{ stat: 'sell', v: 1, q: ${q}${cursed ? ', cursed: true' : ''} }] })`);
    const leg = g.run(`Object.values(ITEMS).find(it => it.rarity === 'legendary').id`);
    const asc = g.run(`Object.values(ITEMS).find(it => it.rarity === 'ascended').id`);
    assert.ok(r(leg, 0.9, 0) > r(leg, 0.3, 0));
    assert.ok(r(asc, 0.5, 0) > r(leg, 0.5, 0));
    assert.ok(r(leg, 0.5, 5) > r(leg, 0.5, 0));
    assert.strictEqual(r(leg, 0.9, 0, true), 0);
});

test('reflect disabled at max stars', () => {
    const g = world3();
    g.run('state.gear[0].stars = MAX_STARS;');
    force(g, 0.01);
    assert.strictEqual(g.run('reflectGear(1)'), null);
});

test('dust and wards persist through rebirth and ascension', () => {
    const g = loadGame();
    g.run('state.ascensions = 2; state.rebirths = 0; state.dust = 7; state.wards = 2; state.credits = rebirthCost(); doRebirth();');
    assert.strictEqual(g.run('state.rebirths'), 1);
    assert.strictEqual(g.run('state.dust'), 7);
    g.run('state.rebirths = 5; state.credits = rebirthCost(); doAscend();');
    assert.strictEqual(g.run('state.ascensions'), 3);
    assert.strictEqual(g.run('state.dust'), 7);
    assert.strictEqual(g.run('state.wards'), 2);
});

test('dust and wards load from a save', () => {
    const g = loadGame();
    g.run(`applySave({ ascensions: 3, rebirths: 0, credits: 0, dust: 12, wards: 1 })`);
    assert.strictEqual(g.run('state.dust'), 12);
    assert.strictEqual(g.run('state.wards'), 1);
});

test('blocked while spinning or answering', () => {
    const g = world3();
    force(g, 0.01);
    assert.strictEqual(g.run('spinning = true; reflectGear(1)'), null);
    assert.strictEqual(g.run('spinning = false; answering = true; reflectGear(1)'), null);
    assert.strictEqual(g.run('state.gear[0].stars || 0'), 0);
});

test('drops only in World 3+', () => {
    const g = loadGame();
    g.run('Math.random = () => 0;');
    g.run('state.ascensions = 2; state.dust = 0; state.wards = 0; dropExtras(worldCrates()[3]);');
    assert.strictEqual(g.run('state.dust + state.wards'), 0);
    g.run('state.ascensions = 3; dropExtras(worldCrates()[3]);');
    assert.ok(g.run('state.dust') > 0);
    assert.strictEqual(g.run('state.wards'), 1);
});
