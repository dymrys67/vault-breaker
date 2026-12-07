const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('../tools/load-game');

// Roll N gear in the sandbox and return [{ slot, stats: [..], qs: [..] }]
function rolls(g, n, world, filter) {
    return g.run(`(() => {
        recalcStats();
        const pool = Object.values(ITEMS).filter(it => isCool(it) && (${filter || '() => true'})(it));
        const out = [];
        for (let i = 0; i < ${n}; i++) {
            const it = pool[i % pool.length];
            const gear = rollGear(it, ${world});
            out.push({ slot: it.slot, stats: gear.perks.map(p => p.stat), qs: gear.perks.map(p => p.q) });
        }
        return out;
    })()`);
}

test('no duplicate stats', () => {
    const g = loadGame();
    for (const r of rolls(g, 20000, 2)) {
        assert.strictEqual(new Set(r.stats).size, r.stats.length, 'duplicate stat: ' + r.stats.join(','));
    }
});

test('world 1 line counts unchanged', () => {
    const g = loadGame();
    for (const r of rolls(g, 5000, 1)) {
        assert.strictEqual(r.stats.length, r.slot === 'knife' ? 2 : 1);
    }
});

test('world 2 line odds', () => {
    const g = loadGame();
    const rs = rolls(g, 50000, 2, "it => it.slot !== 'knife'");
    const share = n => rs.filter(r => r.stats.length === n).length / rs.length;
    assert.ok(Math.abs(share(1) - 0.85) < 0.01, '1 line ' + share(1));
    assert.ok(Math.abs(share(2) - 0.14) < 0.01, '2 lines ' + share(2));
    assert.ok(Math.abs(share(3) - 0.01) < 0.01, '3 lines ' + share(3));
});

test('knives 2-4 lines', () => {
    const g = loadGame();
    for (const r of rolls(g, 20000, 2, "it => it.slot === 'knife'")) {
        assert.ok(r.stats.length >= 2 && r.stats.length <= 4, 'knife lines ' + r.stats.length);
    }
});

test('knife extra lines are rarer', () => {
    const g = loadGame();
    const rs = rolls(g, 100000, 2, "it => it.slot === 'knife'");
    const share = n => rs.filter(r => r.stats.length === n).length / rs.length;
    assert.ok(Math.abs(share(3) - 0.10) < 0.01, '3 lines ' + share(3));
    // A 4-line knife would hold Luck, Double Shot and Sell together, which is never allowed.
    assert.strictEqual(share(4), 0, '4 lines ' + share(4));
});

test('quality leans low', () => {
    const g = loadGame();
    const { mean, maxed } = g.run(`(() => {
        let s = 0, m = 0; const n = 100000;
        for (let i = 0; i < n; i++) { const p = rollPerk('sell', [10, 20]); s += p.q; if (p.q >= 1) m++; }
        return { mean: s / n, maxed: m / n };
    })()`);
    assert.ok(mean >= 0.31 && mean <= 0.36, 'mean q ' + mean);
    assert.ok(maxed >= 0.004 && maxed <= 0.006, 'maxed share ' + maxed);
});
