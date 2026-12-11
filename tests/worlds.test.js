const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('../tools/load-game');

const at = (g, asc, reb = 0) => g.run(`state.ascensions = ${asc}; state.rebirths = ${reb};`);

test('world mapping', () => {
    const g = loadGame();
    const map = { 0: 1, 1: 1, 2: 2, 3: 3, 7: 3 };
    for (const [a, w] of Object.entries(map)) {
        at(g, +a);
        assert.strictEqual(g.run('currentWorld()'), w, 'A' + a);
    }
});

test('only current world crates unlock', () => {
    const g = loadGame();
    at(g, 2);
    const worlds = g.run('JSON.stringify(CRATES.filter(crateUnlocked).map(c => c.world))');
    assert.ok(JSON.parse(worlds).length >= 7, 'too few World 2 crates');
    JSON.parse(worlds).forEach(w => assert.strictEqual(w, 2));
    assert.strictEqual(g.run('crateUnlocked(CRATE.scrap)'), false);
});

test('ascendant only at A1', () => {
    const g = loadGame();
    at(g, 0); assert.strictEqual(g.run('crateUnlocked(CRATE.ascendant)'), false);
    at(g, 1); assert.strictEqual(g.run('crateUnlocked(CRATE.ascendant)'), true);
    at(g, 2); assert.strictEqual(g.run('crateUnlocked(CRATE.ascendant)'), false);
});

test('old ascension crates are gone', () => {
    const g = loadGame();
    assert.strictEqual(g.run('!!CRATE.eternal || !!CRATE.genesis'), false);
});

test('each world has 7-9 crates, a free one, and a high knife', () => {
    const g = loadGame();
    const info = JSON.parse(g.run(`JSON.stringify(WORLDS.map(w => {
        const list = CRATES.filter(c => c.world === w.id).sort((a, b) => a.price - b.price);
        const upper = list.slice(Math.floor(list.length / 2));
        return { n: list.length, free: list[0].price === 0,
                 knife: upper.some(c => c.itemIds.some(id => ITEMS[id].slot === 'knife' && isCool(ITEMS[id]))) };
    }))`));
    assert.strictEqual(info.length, 3);
    info.forEach((w, i) => {
        assert.ok(w.n >= 7 && w.n <= 10, `world ${i + 1} has ${w.n} crates`);
        assert.ok(w.free, `world ${i + 1} has no free crate`);
        assert.ok(w.knife, `world ${i + 1} has no Legendary+ knife in its upper half`);
    });
});

test('every crate covers its rarities', () => {
    const g = loadGame();
    const missing = g.run(`CRATES.flatMap(c => Object.keys(c.weights)
        .filter(r => !c.itemIds.some(id => ITEMS[id].rarity === r)).map(r => c.id + ':' + r)).join(',')`);
    assert.strictEqual(missing, '');
});

test('ids unique, names ASCII', () => {
    const g = loadGame();
    const ids = JSON.parse(g.run('JSON.stringify(CRATES.flatMap(c => c.itemIds))'));
    assert.strictEqual(new Set(ids).size, ids.length, 'duplicate item ids');
    const crateIds = JSON.parse(g.run('JSON.stringify(CRATES.map(c => c.id))'));
    assert.strictEqual(new Set(crateIds).size, crateIds.length, 'duplicate crate ids');
    const names = JSON.parse(g.run('JSON.stringify(Object.values(ITEMS).map(i => i.name).concat(CRATES.map(c => c.name), WORLDS.map(w => w.name)))'));
    names.forEach(n => assert.ok(/^[\x20-\x7e]+$/.test(n), 'non-ASCII name ' + n));
});

test('prices climb about 1000x per world', () => {
    const g = loadGame();
    const tops = JSON.parse(g.run(`JSON.stringify(WORLDS.map(w => Math.max(...CRATES.filter(c => c.world === w.id && !c.ascension).map(c => c.price))))`));
    assert.ok(tops[1] / tops[0] >= 300 && tops[1] / tops[0] <= 3000, 'W2/W1 ' + tops[1] / tops[0]);
    assert.ok(tops[2] / tops[1] >= 300 && tops[2] / tops[1] <= 3000, 'W3/W2 ' + tops[2] / tops[1]);
});

test('A3 R5 cannot ascend or rebirth past R5', () => {
    const g = loadGame();
    at(g, 3, 5);
    g.run('state.credits = rebirthCost() * 10');
    assert.strictEqual(g.run('canAscend()'), false);
    g.run('doAscend(); doRebirth();');
    assert.strictEqual(g.run('state.ascensions'), 3);
    assert.strictEqual(g.run('state.rebirths'), 5);
});

test('stale activeCrate falls back', () => {
    const g = loadGame();
    g.run(`applySave({ ascensions: 2, rebirths: 0, activeCrate: 'singularity', credits: 0 })`);
    assert.strictEqual(g.run('state.activeCrate'), g.run('worldCrates()[0].id'));
    assert.strictEqual(g.run('CRATE[state.activeCrate].world'), 2);
});

test('ascending into World 2 starts at its first crate', () => {
    const g = loadGame();
    at(g, 1, 5);
    g.run('state.activeCrate = "ascendant"; state.credits = rebirthCost(); doAscend();');
    assert.strictEqual(g.run('state.ascensions'), 2);
    assert.strictEqual(g.run('state.activeCrate'), g.run('worldCrates()[0].id'));
});

test('rebirthing in World 2 stays in World 2', () => {
    const g = loadGame();
    at(g, 2, 0);
    g.run('state.activeCrate = worldCrates()[3].id; state.credits = rebirthCost(); doRebirth();');
    assert.strictEqual(g.run('state.rebirths'), 1);
    assert.strictEqual(g.run('CRATE[state.activeCrate].world'), 2);
});

test('rebirth cost scales with the world', () => {
    const g = loadGame();
    at(g, 1, 0); const w1 = g.run('rebirthCost()');
    at(g, 2, 0); const w2 = g.run('rebirthCost()');
    at(g, 3, 0); const w3 = g.run('rebirthCost()');
    assert.ok(w2 / w1 >= 100, 'W2 vs W1 ' + w2 / w1);
    assert.ok(w3 / w2 >= 100, 'W3 vs W2 ' + w3 / w2);
});

test('shop and head start prices scale with the world', () => {
    const g = loadGame();
    g.run('state.perms = { start: 2 };');
    at(g, 1); const p1 = g.run('upgradeCost(UPGRADES[0])'), h1 = g.run('headStart()');
    at(g, 2); const p2 = g.run('upgradeCost(UPGRADES[0])'), h2 = g.run('headStart()');
    assert.strictEqual(p2, p1 * 1000);
    assert.strictEqual(h2, h1 * 1000);
});

test('token upgrades cost more in each later world', () => {
    const g = loadGame();
    const multi = w => { at(g, w); return g.run(`upgradeCost(UPGRADES.find(u => u.id === 'multi'))`); };
    assert.ok(multi(2) > multi(1), 'W2 multi not dearer');
    assert.ok(multi(3) > multi(2), 'W3 multi not dearer');
});

test('each later world has tougher crates and thinner payback', () => {
    const g = loadGame();
    const w = JSON.parse(g.run(`JSON.stringify(WORLDS.map(w => {
        const list = worldCrates(w.id).filter(c => !c.ascension);
        const paid = list.filter(c => c.price > 0);
        const payback = paid.map(c => {
            const total = Object.values(c.weights).reduce((a, b) => a + b, 0);
            const avg = Object.entries(c.weights).reduce((s, [r, x]) => s + x / total * RARITY[r].value, 0);
            return c.valueMult * avg / c.price;
        });
        return { hp: list.reduce((s, c) => s + c.hp, 0), payback: Math.max(...payback) };
    }))`));
    assert.ok(w[1].hp > w[0].hp && w[2].hp > w[1].hp, 'hp ' + w.map(x => x.hp));
    assert.ok(w[1].payback < w[0].payback && w[2].payback < w[1].payback, 'payback ' + w.map(x => x.payback));
    assert.ok(w[2].payback > 1, 'World 3 crates must still pay back');
});

test('ascend card names what comes next', () => {
    const g = loadGame();
    at(g, 0); assert.strictEqual(g.run('ascendUnlockText()'), 'Unlocks the Ascendant Vault');
    at(g, 1); assert.strictEqual(g.run('ascendUnlockText()'), 'Enter World 2: Frostbound');
    at(g, 2); assert.strictEqual(g.run('ascendUnlockText()'), 'Enter World 3: The Mirror Realm');
});

test('the new-world intro plays only when the world changes', () => {
    const g = loadGame();
    g.run('var introFor = []; playWorldIntro = w => { introFor.push(w.id); return Promise.resolve(); };');
    at(g, 0, 5); g.run('state.credits = rebirthCost(); doAscend();');
    assert.strictEqual(g.run('state.ascensions'), 1);
    assert.strictEqual(g.run('JSON.stringify(introFor)'), '[]');
    at(g, 1, 5); g.run('state.credits = rebirthCost(); doAscend();');
    assert.strictEqual(g.run('JSON.stringify(introFor)'), '[2]');
});

test('Eternal Core keeps a quarter of Parallel Processing (rounded down) in a new world', () => {
    const ascend = (asc, core) => {
        const g = loadGame();   // fresh game each time (the new-world intro blocks a second ascend)
        at(g, asc, 5);
        g.run(`state.shardPerms = { core: ${core} }; state.upgrades = { multi: 9, speed: 5 }; state.credits = rebirthCost(); doAscend();`);
        return JSON.parse(g.run('JSON.stringify(state.upgrades)'));
    };
    assert.deepStrictEqual(ascend(0, 1), { multi: 9, speed: 5 }, 'A0 -> A1 stays in World 1: all kept');
    assert.deepStrictEqual(ascend(1, 1), { multi: 2, speed: 5 }, 'A1 -> A2 is a new world: a quarter of multi kept, rounded down');
    assert.deepStrictEqual(ascend(1, 0), {}, 'no Eternal Core: everything resets');
});

test('World 2 token upgrades cost 6x World 1 (were 12x); World 3 stays 25x', () => {
    const g = loadGame();
    const cost = (asc, id) => g.run(`state.ascensions = ${asc}; upgradeCost(UPGRADES.find(u => u.id === '${id}'))`);
    for (const id of ['multi', 'speed']) {
        assert.strictEqual(cost(2, id), cost(1, id) * 6, id + ' World 2');
        assert.strictEqual(cost(3, id), cost(1, id) * 25, id + ' World 3');
    }
});
test('World 3 rebirths cost 4x more (keeps its pace with the higher stat caps); Worlds 1-2 unchanged', () => {
    const g = loadGame();
    const cost = asc => g.run(`state.ascensions = ${asc}; state.rebirths = 1; rebirthCost()`);
    const base = asc => g.run(`REBIRTH_BASE_COST * WORLDS[${Math.max(1, asc) - 1}].scale * REBIRTH_COST_GROWTH`);
    assert.strictEqual(cost(2), base(2), 'World 2');
    assert.strictEqual(cost(3), base(3) * 4, 'World 3');
});
