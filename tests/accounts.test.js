const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('../tools/load-game');
function game() {
    const g = loadGame();
    g.run(`Moderation.check = () => {}; location.protocol = 'http:'; location.reload = () => { reloads++; }; var reloads = 0;
        var rows = {}, reads = [], writes = [];
        const writeResult = saved => ({ select: () => ({ maybeSingle: async () => ({ data: saved, error: null }) }) });
        Online.sb = { from: () => ({ select: () => ({ eq: (column, id) => ({ maybeSingle: async () => { reads.push(id); return rows[id] || { data: null, error: null }; } }) }), upsert: row => { writes.push(row); return writeResult({ updated_at: row.updated_at }); },
          update: row => ({ eq: (_column, id) => ({ eq: (_stampColumn, stamp) => {
              if (rows[id]?.data?.updated_at !== stamp) return writeResult(null);
              writes.push({ ...row, user_id: id });
              return writeResult({ updated_at: row.updated_at });
          } }) }) }),
          auth: { getSession: async () => ({ data: { session: { user: Online.user } }, error: null }) } };
        Online.pushBoard = () => {};`);
    return g;
}
test('each account loads cloud data and a new account never inherits browser progress', async () => {
    const g = game();
    g.run(`state.credits = 99999; rows.a = { data: { data: { credits: 120 } } }; rows.b = { data: { data: { credits: 240 } } };`);
    await g.run(`Online.enter({ id: 'a' })`);
    assert.equal(g.run('state.credits'), 120);
    await g.run(`Online.enter({ id: 'b' })`);
    assert.equal(g.run('state.credits'), 240);
    await g.run(`Online.enter({ id: 'new' })`);
    assert.equal(g.run('state.credits'), g.run('defaultState().credits'));
    assert.equal(g.run('writes.length'), 0);
});
test('cloud read failures block uploads instead of using a local save', async () => {
    const g = game();
    g.run(`state.credits = 999; rows.a = { error: new Error('Network down') };`);
    await assert.rejects(g.run(`Online.enter({ id: 'a' })`), /Network down/);
    await g.run('Online.flush()');
    assert.equal(g.run('Online.mode'), 'loading');
    assert.equal(g.run('writes.length'), 0);
});
test('signed-in progress never overwrites guest local storage', () => {
    const g = game();
    g.run(`state.credits = 123; saveGame(); Online.mode = 'online'; state.credits = 999; saveGame(); Online.playOffline();`);
    assert.equal(g.run('state.credits'), 123);
    assert.equal(g.run('Online.user'), null);
});
test('late cloud response cannot replace a more recently selected account', async () => {
    const g = game();
    g.run(`var release; Online.sb.from = () => ({ select: () => ({ eq: (col, id) => ({ maybeSingle: () => id === 'a' ? new Promise(resolve => { release = resolve; }) : Promise.resolve({ data: { data: { credits: 240 } } }) }) }) });`);
    const first = g.run(`Online.enter({ id: 'a' })`);
    await g.run(`Online.enter({ id: 'b' })`);
    g.run(`release({ data: { data: { credits: 120 } } });`);
    await first;
    assert.equal(g.run('state.credits'), 240);
    assert.equal(g.run('Online.user.id'), 'b');
});
test('session identity mismatch prevents writing the previous account save', async () => {
    const g = game();
    await g.run(`Online.enter({ id: 'a' })`);
    g.run(`Online.sb.auth.getSession = async () => ({ data: { session: { user: { id: 'b' } } } });`);
    await g.run('Online.flush()');
    assert.equal(g.run('writes.length'), 0);
    assert.equal(g.run('Online.mode'), 'loading');
    assert.equal(g.run('reloads'), 1);
});
test('uploads use a snapshot and bind it to the signed-in account', async () => {
    const g = game();
    await g.run(`Online.enter({ id: 'a' })`);
    g.run('state.credits = 100');
    await g.run('Online.flush()');
    g.run('state.credits = 200');
    assert.equal(g.run('writes[0].user_id'), 'a');
    assert.equal(g.run('writes[0].data.credits'), 100);
});

test('cloud loads preserve moderator-assigned negative money and tokens', async () => {
    const g = game();
    g.run(`rows.a = { data: { data: { credits: -500, tokens: -25.5, ascensions: 4, rebirths: 1 } } };`);
    await g.run(`Online.enter({ id: 'a' })`);
    assert.equal(g.run('state.credits'), -500);
    assert.equal(g.run('state.tokens'), -25.5);
    assert.equal(g.run('state.ascensions'), 4);
    assert.equal(g.run('state.rebirths'), 1);
});


test('autosave stops when a moderator edit changed the cloud save', async () => {
    const g = game();
    g.run(`rows.a = { data: { data: { credits: 120 }, updated_at: '2026-01-01T00:00:00Z' } };`);
    await g.run(`Online.enter({ id: 'a' })`);
    g.run(`state.credits = 150; rows.a.data.updated_at = '2026-01-01T00:00:01Z';`);
    await g.run('Online.flush()');
    assert.equal(g.run('writes.length'), 0);
    assert.equal(g.run('Online.saveConflict'), true);
    assert.match(g.run('Online.error'), /Reload/);
});
