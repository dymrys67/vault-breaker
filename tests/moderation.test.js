const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('../tools/load-game');

test('normal and offline accounts get an empty Cfg panel', () => {
    const g = loadGame();
    assert.equal(g.run(`(() => { const c = { innerHTML: 'old' }; renderSettingsTab(c); return c.innerHTML; })()`), '');
    assert.equal(g.run(`(() => { Moderation.allowed = true; Online.mode = 'local'; const c = { innerHTML: 'old' }; renderSettingsTab(c); return c.innerHTML; })()`), '');
});

test('moderator calls use the database RPC and surface permission errors', async () => {
    const g = loadGame();
    g.run(`Online.sb = { rpc: async (name, args) => ({ data: { name, args }, error: null }) };`);
    const result = await g.run(`Moderation.call({ action: 'access' })`);
    assert.equal(result.name, 'vb_admin');
    assert.equal(result.args.body.action, 'access');
    g.run(`Online.sb.rpc = async () => ({ error: { message: 'Not authorized' } });`);
    await assert.rejects(g.run(`Moderation.call({ action: 'search' })`), /Not authorized/);
});

test('Mod tab appears only for an online authorized account; Cfg remains empty', () => {
    const g = loadGame();
    const tabs = () => g.run(`renderTabBar(); document.getElementById('tab-bar').innerHTML`);
    assert.doesNotMatch(tabs(), /switchTab\('mod'\)/);
    g.run(`Moderation.allowed = true; Online.mode = 'online';`);
    assert.match(tabs(), /switchTab\('mod'\)/);
    assert.equal(g.run(`const cfg = { innerHTML: 'old' }; renderSettingsTab(cfg); cfg.innerHTML;`), '');
    g.run(`Online.mode = 'local';`);
    assert.doesNotMatch(tabs(), /switchTab\('mod'\)/);
});

test('permission refresh explains missing SQL and wrong-account membership, then discovers grants', async () => {
    const g = loadGame();
    g.run(`Online.mode = 'online'; Online.user = { id: 'test-uid', email: 'test@example.com' }; state.activeTab = 'settings';
        Online.sb = { rpc: async () => ({ error: { code: 'PGRST202', message: 'Missing function' } }) };`);
    await g.run(`Moderation.check(true)`);
    assert.match(g.run('Moderation.notice'), /entire supabase\/moderation.sql/);
    assert.equal(g.run('Moderation.allowed'), false);
    g.run(`Online.sb.rpc = async () => ({ error: { code: '42501', message: 'Not authorized' } });`);
    await g.run(`Moderation.check(true)`);
    assert.match(g.run('Moderation.notice'), /No moderator access for this account/);
    g.run(`Online.sb.rpc = async () => ({ data: { allowed: true } });`);
    await g.run(`Moderation.check(true)`);
    assert.equal(g.run('Moderation.allowed'), true);
    assert.match(g.run(`document.getElementById('tab-bar').innerHTML`), /switchTab\('mod'\)/);
});

test('revocation removes the Mod tab and clears an open moderation panel', async () => {
    const g = loadGame();
    g.run(`Online.mode = 'online'; Online.user = { id: 'test-uid' }; Moderation.allowed = true; state.activeTab = 'mod';
        Online.sb = { rpc: async () => ({ error: { code: '42501', message: 'Not authorized' } }) };`);
    await g.run('Moderation.check(true)');
    assert.equal(g.run('Moderation.allowed'), false);
    assert.equal(g.run('state.activeTab'), 'settings');
    assert.equal(g.run(`document.getElementById('sidebar-content').innerHTML`), '');
});

test('reapplying retains unrelated cloud changes and flags overlapping fields', () => {
    const g = loadGame();
    const result = g.run(`Moderation.mergeDraft(
        { credits: 100, tokens: 5, gear: [], stats: { a: 1, b: 2 } },
        { credits: 200, tokens: 5, stats: { b: 2, a: 1 } },
        { credits: 150, tokens: 8, gear: [], stats: { a: 2, b: 2 }, ascensions: 1 }
    )`);
    assert.deepEqual(JSON.parse(JSON.stringify(result)), {
        merged: { credits: 200, tokens: 8, stats: { a: 2, b: 2 }, ascensions: 1 },
        conflicts: ['credits']
    });
});

test('sidebar redraws and tab switches reuse the open moderation editor', () => {
    const g = loadGame();
    g.run(`Online.mode = 'online'; Moderation.allowed = true;
        var searches = 0;
        Online.sb = { rpc: async () => { searches++; return { data: { users: [] } }; } };
        const sidebar = document.getElementById('sidebar-content');
        sidebar.replaceChildren = el => { sidebar.firstElementChild = el; };
        document.createElement = () => ({ append() {}, setAttribute() {}, replaceChildren() {} });
        switchTab('mod');
        var originalPanel = sidebar.firstElementChild;
        rerenderSidebar();
        switchTab('settings');
        sidebar.firstElementChild = undefined;
        switchTab('mod');`);
    assert.equal(g.run('sidebar.firstElementChild === originalPanel'), true);
    assert.equal(g.run('searches'), 1);
});
