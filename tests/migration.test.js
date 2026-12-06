const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { loadGame } = require('../tools/load-game');

const OLD = fs.readFileSync(path.join(__dirname, 'fixtures', 'v0067-save.json'), 'utf8');
const gearBy = (g, uid) => g.run(`state.gear.find(x => x.uid === ${uid})`);
const perk = (gear, stat) => gear.perks.find(p => p.stat === stat).v;

function applyOld() {
    const g = loadGame();
    assert.strictEqual(g.run(`applySave(${OLD})`), true);
    return g;
}

test('old perks drop to 10%', () => {
    const g = applyOld();
    const knife = gearBy(g, 5), gloves = gearBy(g, 6), pistol = gearBy(g, 7);
    assert.strictEqual(perk(knife, 'sell'), 16);
    assert.strictEqual(perk(knife, 'dmg'), 24);
    assert.strictEqual(perk(gloves, 'luck'), 0.1);
    assert.strictEqual(perk(pistol, 'dshot'), 4);
});

test('runs once', () => {
    const g = applyOld();
    g.run(`applySave(JSON.parse(JSON.stringify(state)))`);
    assert.strictEqual(perk(gearBy(g, 5), 'sell'), 16);
});

test('old code import migrates once', () => {
    const g = loadGame();
    const code = g.run(`SAVE_CODE_PREFIX + btoa(${JSON.stringify(OLD)})`);
    g.run(`applySave(decodeCode(${JSON.stringify(code)}))`);
    assert.strictEqual(perk(gearBy(g, 5), 'sell'), 16);
    g.run(`applySave(decodeCode(exportCode()))`);
    assert.strictEqual(perk(gearBy(g, 5), 'sell'), 16);
});

test('heirloom becomes locked', () => {
    const g = applyOld();
    const knife = gearBy(g, 5);
    assert.ok(knife.keep && knife.bound, 'heirloom not locked');
    assert.strictEqual(knife.empower, undefined);
    assert.ok(!g.run('state.heirloomUid'), 'heirloomUid still set');
    assert.strictEqual(g.run('state.shardPerms.heirloom'), undefined);
    assert.strictEqual(g.run('state.equipped.knife'), 5);
});

test('shard refund', () => {
    const g = applyOld();
    // 12 owned + 25 slot + empower levels 0 and 1: ceil(6) + ceil(9)
    assert.strictEqual(g.run('state.shards'), 12 + 25 + 6 + 9);
});

test('a fresh game needs no migration', () => {
    const g = loadGame();
    g.run(`state.gear = [{ uid: 1, id: 'sunfire_charm', perks: [{ stat: 'sell', v: 40, q: 0.5 }] }]`);
    g.run(`applySave(JSON.parse(JSON.stringify(state)))`);
    assert.strictEqual(perk(gearBy(g, 1), 'sell'), 40);
});
