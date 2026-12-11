const test = require('node:test');
const assert = require('node:assert');
const { loadGame } = require('../tools/load-game');

// Slide one row (as a 4x4 board with the row on top) and return the top row.
const row = (g, cells, dir = 'left') => {
    const board = [...cells, ...Array(12).fill(0)];
    return JSON.parse(g.run(`JSON.stringify(slideBoard(${JSON.stringify(board)}, '${dir}'))`));
};

test('ore tiers', () => {
    const g = loadGame();
    assert.strictEqual(g.run('ORES.length'), 11);
    assert.strictEqual(g.run('ORES[0].name'), 'Coal');
    assert.strictEqual(g.run('ORES[10].name'), 'Void Crystal');
});

test('two matching ores merge into the next tier', () => {
    const g = loadGame();
    const r = row(g, [1, 1, 0, 0]);
    assert.deepStrictEqual(r.board.slice(0, 4), [2, 0, 0, 0]);
    assert.deepStrictEqual(r.merged, [2]);
    assert.strictEqual(r.moved, true);
});

test('a tile merges at most once per move', () => {
    const g = loadGame();
    assert.deepStrictEqual(row(g, [1, 1, 1, 1]).board.slice(0, 4), [2, 2, 0, 0]);
    assert.deepStrictEqual(row(g, [1, 1, 2, 0]).board.slice(0, 4), [2, 2, 0, 0]);
    assert.deepStrictEqual(row(g, [2, 1, 1, 0]).board.slice(0, 4), [2, 2, 0, 0]);
    assert.deepStrictEqual(row(g, [1, 0, 1, 3]).board.slice(0, 4), [2, 3, 0, 0]);
});

test('right, up and down slide the right way', () => {
    const g = loadGame();
    assert.deepStrictEqual(row(g, [1, 1, 0, 2], 'right').board.slice(0, 4), [0, 0, 2, 2]);
    const col = [3, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0];
    const down = JSON.parse(g.run(`JSON.stringify(slideBoard(${JSON.stringify(col)}, 'down'))`)).board;
    assert.deepStrictEqual([down[0], down[4], down[8], down[12]], [0, 0, 4, 1]);
    const up = JSON.parse(g.run(`JSON.stringify(slideBoard(${JSON.stringify(col)}, 'up'))`)).board;
    assert.deepStrictEqual([up[0], up[4], up[8], up[12]], [4, 1, 0, 0]);
});

test('the top ore never merges further', () => {
    const g = loadGame();
    const r = row(g, [11, 11, 0, 0]);
    assert.deepStrictEqual(r.board.slice(0, 4), [11, 11, 0, 0]);
    assert.deepStrictEqual(r.merged, []);
});

test('a move that changes nothing does nothing', () => {
    const g = loadGame();
    g.run(`state.merge.board = [1,2,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0]; lastMergeAt = 0;`);
    assert.strictEqual(g.run(`mergeMove('left')`), null);
    assert.strictEqual(g.run('state.merge.board.filter(Boolean).length'), 2, 'no new ore after a dead move');
});

test('a real move pays tokens and adds one new ore', () => {
    const g = loadGame();
    g.run(`state.tokens = 0; state.merge.board = [1,1,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0]; state.merge.earned = 0; lastMergeAt = 0;`);
    const got = g.run(`mergeMove('left')`);
    assert.strictEqual(got, g.run('mergePay(2)'));
    assert.strictEqual(g.run('state.tokens'), got);
    assert.strictEqual(g.run('state.merge.earned'), got);
    assert.strictEqual(g.run('state.merge.board.filter(Boolean).length'), 2, 'merged ore + one new ore');
    assert.strictEqual(g.run('state.merge.best'), 2);
});

test('moves too close together are ignored (key-spam guard)', () => {
    const g = loadGame();
    g.run(`state.merge.board = [1,1,0,0, 1,1,0,0, 0,0,0,0, 0,0,0,0]; lastMergeAt = 0;`);
    assert.ok(g.run(`mergeMove('left')`) > 0);
    assert.strictEqual(g.run(`mergeMove('right')`), null, 'second move inside the lock window');
    g.run('lastMergeAt = 0;');
    assert.notStrictEqual(g.run(`mergeMove('right')`), null);
});

test('pay grows with tier and upgrades, and is the same in every world', () => {
    const g = loadGame();
    const pay = t => g.run(`mergePay(${t})`);
    for (let t = 3; t <= 11; t++) assert.ok(pay(t) > pay(t - 1), 'tier ' + t);
    const base = pay(5);
    g.run('state.ascensions = 2;');
    assert.ok(Math.abs(pay(5) - base) < 1e-9, 'World 2 pays the same as World 1');
    g.run('state.ascensions = 0; state.perms = { miner: 1 };');
    assert.ok(Math.abs(pay(5) - base * 1.2) < 1e-6, 'Ore Yield +20%');
    g.run('state.perms = {}; state.shardPerms = { drill: 1 };');
    assert.ok(Math.abs(pay(5) - base * 1.25) < 1e-6, 'Deep Drill +25%');
});

test('big ores pay steeply up to Ruby, then only 2x per tier (no jackpot boards)', () => {
    const g = loadGame();
    const pay = t => g.run(`mergePay(${t})`);
    const soft = g.run('MERGE_SOFT_TIER'), growth = g.run('MERGE_PAY_GROWTH');
    assert.ok(growth > 2, 'steep growth below the soft tier');
    for (let t = 3; t <= soft; t++) assert.ok(Math.abs(pay(t) / pay(t - 1) - growth) < 1e-9, 'tier ' + t + ' steep');
    for (let t = soft + 1; t <= 11; t++) assert.ok(Math.abs(pay(t) / pay(t - 1) - 2) < 1e-9, 'tier ' + t + ' soft');
    // one Void Crystal board can't buy out every World 1 token upgrade
    assert.ok(pay(11) * 2 < 25000, 'top ore pays ' + pay(11));
});

test('a full board is detected and New Board keeps your tokens', () => {
    const g = loadGame();
    g.run(`state.tokens = 50; state.merge.earned = 30;
           state.merge.board = [1,2,1,2, 2,1,2,1, 1,2,1,2, 2,1,2,1];`);
    assert.strictEqual(g.run('canMove(state.merge.board)'), false);
    g.run('newMergeBoard();');
    assert.strictEqual(g.run('state.tokens'), 50);
    assert.strictEqual(g.run('state.merge.earned'), 0);
    assert.strictEqual(g.run('state.merge.board.filter(Boolean).length'), 2);
    assert.strictEqual(g.run('canMove(state.merge.board)'), true);
});

test('the board survives saving, rebirth and ascension', () => {
    const g = loadGame();
    g.run(`state.merge.board = [5,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,3]; state.merge.best = 5;`);
    const saved = g.run('JSON.stringify(state)');
    const g2 = loadGame();
    g2.run(`applySave(${saved});`);
    assert.strictEqual(g2.run('state.merge.board[0]'), 5);
    g2.run('state.credits = rebirthCost(); doRebirth();');
    assert.strictEqual(g2.run('state.rebirths'), 1);
    assert.strictEqual(g2.run('state.merge.board[15]'), 3);
    g2.run('state.rebirths = 5; state.credits = rebirthCost(); doAscend();');
    assert.strictEqual(g2.run('state.merge.board[0]'), 5);
});

test('the Miner is gone and old saves still load', () => {
    const g = loadGame();
    assert.strictEqual(g.run(`typeof startMiner`), 'undefined');
    assert.ok(!g.run(`TABS.some(t => t.id === 'miner')`));
    assert.ok(g.run(`TABS.some(t => t.id === 'merge')`));
    g.run(`applySave({ credits: 5, tokens: 3, activeTab: 'miner', stats: { opened: 1, earned: 2, bestCombo: 40 }, perms: { miner: 2 }, shardPerms: { drill: 1 } })`);
    assert.strictEqual(g.run('state.activeTab'), 'merge', 'old Miner tab opens Ore Merge');
    assert.strictEqual(g.run('permLevel("miner")'), 2);
    assert.strictEqual(g.run('state.merge.board.length'), 16);
    assert.ok(g.run('state.merge.board.filter(Boolean).length') >= 2, 'a fresh board is ready');
});

test('a broken saved board is replaced with a fresh one', () => {
    const g = loadGame();
    g.run(`applySave({ merge: { board: [99, 'x'], earned: -5, best: 'z' } })`);
    assert.strictEqual(g.run('state.merge.board.length'), 16);
    assert.ok(g.run('state.merge.board.every(t => Number.isInteger(t) && t >= 0 && t <= ORES.length)'));
    assert.strictEqual(g.run('state.merge.earned'), 0);
});
