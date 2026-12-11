// Vault Breaker balance simulator. Plays the REAL game code (loaded from
// index.html) with a simple bot, and checks the design's balance targets.
//
//   node tools/sim.js --world 2 --player hard --loadout typical
//   node tools/sim.js --fresh                 (brand-new player, A0 R0, World 1)
//   node tools/sim.js --rarity --world 2      (how rare the god knife is)
//   node tools/sim.js --reflect               (reflection economy)
//   node tools/sim.js --check                 (every target; exit 1 on a miss)
//
// Players: hard = no study mode, fast clicks; normal = study mode on.
// Loadouts: empty = nothing locked; typical = 4 locked items with average
// rolls from the previous world; great = 4 locked 3-line items at q ~0.8.
const { loadGame: load } = require('./load-game');
// SIM_HTML: play a different copy of the game (used when tuning numbers).
const loadGame = () => load(process.env.SIM_HTML || undefined);

const PLAYERS = {
    hard:   { cps: 8, overhead: 3 },   // clicks/s, seconds per break (spinner)
    normal: { cps: 6, overhead: 7 }    // + study question
};
// Shard upgrades a player can afford on arrival in each world. Ascensions pay
// 10, 15, 20 shards, so the budget is 10 at A1, 25 at A2, 45 at A3. Spent on
// stats; Eternal Core (15) is the --core variant (token upgrades kept).
const SHARDS_BY_WORLD = {
    1: { edge: 1, golden: 1 },                                  // 8 of 10
    2: { edge: 2, fate: 1, golden: 1, echo: 1 },                // 23 of 25
    3: { edge: 2, fate: 2, golden: 2, echo: 1, drill: 1 }       // 40 of 45
};
// The 4 items a player carries in: one per slot, World 1's best ids.
const CARRY_IDS = ['phoenix_butterfly', 'solar_gloves', 'phoenix_pistol', 'sunfire_charm'];
const LIMIT_H = 200;
// Average roll quality of a typical player's locked lines at the end of A2 (they quench
// all through it). World 3's typical loadout starts here. Measured by --check (endQ).
const A2_END_Q = 0.44;   // 2026-12-11: measured endQ 0.44 (40 runs, Frost 0.02, MAXED hard)

function arg(name, def) {
    const i = process.argv.indexOf('--' + name);
    if (i < 0) return def;
    const v = process.argv[i + 1];
    return v === undefined || v.startsWith('--') ? true : v;
}
// ---------------------------------------------------------------------------
// Ore Merge. Runs inside the game sandbox (stringified), like the bot.
// 'think': a casual but sensible player (keeps big ores in a corner, takes merges).
// 'expert': looks two moves ahead, averaging over where the new ore lands (a strong 2048 player).
// 'mash':  random arrow keys as fast as the key-spam guard allows (4 moves/s).
// Returns tokens earned, seconds spent and boards used.
// ---------------------------------------------------------------------------
// How often the sim's player takes an Ore Merge break, and for how long (SIM_MERGE="every,break" to try others).
const [MERGE_EVERY_SEC, MERGE_BREAK_SEC] = (process.env.SIM_MERGE || '600,15').split(',').map(Number);
const MERGE_PLAYERS = { think: { movesPerSec: 3, newBoardSec: 2 }, expert: { movesPerSec: 3, newBoardSec: 2 }, mash: { movesPerSec: 4, newBoardSec: 1 } };
function playMerge(strategy, seconds, speed) {
    const DIRS = ['down', 'left', 'right', 'up'];
    const empties = b => b.filter(t => !t).length;
    // Corner play: big ores snake along the bottom row from the bottom-left corner.
    // One move ahead, scored by a weight grid; 'up' only when nothing else moves.
    const W = [ 0,  1,  2,  3,
                7,  6,  5,  4,
                8,  9, 10, 11,
               15, 14, 13, 12].map(r => Math.pow(1.6, r));
    const value = b => b.reduce((a, t, i) => a + (t ? Math.pow(2, t) * W[i] : 0), 0) + empties(b) * 40;
    function pickThink(board) {
        let best = null, bestScore = -Infinity;
        DIRS.forEach(d => {
            const r = slideBoard(board, d);
            if (!r.moved) return;
            const score = value(r.board) - (d === 'up' ? 1e12 : 0);
            if (score > bestScore) { bestScore = score; best = d; }
        });
        return best;
    }
    function pickExpert(board) {
        let best = null, bestScore = -Infinity;
        DIRS.forEach(d => {
            const r = slideBoard(board, d);
            if (!r.moved) return;
            const cells = []; r.board.forEach((t, i) => { if (!t) cells.push(i); });
            let total = 0;
            for (const c of cells) {
                const b2 = r.board.slice(); b2[c] = 1;
                let bestNext = -1e15;
                for (const d2 of DIRS) {
                    const r2 = slideBoard(b2, d2);
                    if (!r2.moved) continue;
                    const v = value(r2.board) - (d2 === 'up' ? 1e12 : 0);
                    if (v > bestNext) bestNext = v;
                }
                total += bestNext;
            }
            const score = (cells.length ? total / cells.length : value(r.board)) - (d === 'up' ? 1e12 : 0);
            if (score > bestScore) { bestScore = score; best = d; }
        });
        return best;
    }
    const tops = [];
    let t = 0, boards = 1;
    const before = state.tokens;
    while (t < seconds) {
        if (!canMove(state.merge.board)) { tops.push(Math.max(...state.merge.board)); newMergeBoard(); boards++; t += speed.newBoardSec; continue; }
        const dir = strategy === 'think' ? pickThink(state.merge.board)
                  : strategy === 'expert' ? pickExpert(state.merge.board)
                  : DIRS[Math.floor(Math.random() * 4)];
        lastMergeAt = 0;
        mergeMove(dir);
        t += 1 / speed.movesPerSec;
    }
    tops.push(Math.max(...state.merge.board));
    const avgTop = tops.reduce((a, x) => a + x, 0) / tops.length;
    return { tokens: state.tokens - before, seconds: t, boards, avgTop: Math.round(avgTop * 10) / 10 };
}

// The old Miner, for comparison: each key paid 0.5 + 0.05 x combo (no cap), so long combos paid
// hugely; a slip reset the combo and cost ~1.5s to restart. Players usually built combos of
// 200-300 before slipping. typical: 1.5 keys/s, combo ~250. strong: 2/s, combo ~500.
function minerPerMin({ kps, slip }) {
    const avgCombo = (1 / slip - 1) / 2;
    const perKey = 0.5 + 0.05 * avgCombo;
    const runKeys = 1 / slip, runSec = runKeys / kps + 1.5;
    return Math.round(perKey * runKeys / runSec * 60);
}
const MINER_PLAYERS = { typical: { kps: 1.5, slip: 1 / 250 }, strong: { kps: 2, slip: 1 / 500 } };

// Tokens per minute of Ore Merge at World 1 with no upgrades.
function mergeRates(minutes = 60, speeds = {}) {
    const out = {};
    for (const strategy of ['think', 'expert', 'mash']) {
        const g = loadGame();
        const r = g.run(`(${playMerge.toString()})('${strategy}', ${minutes * 60}, ${JSON.stringify(speeds[strategy] || MERGE_PLAYERS[strategy])})`);
        out[strategy] = Math.round(r.tokens / (r.seconds / 60));
        out[strategy + 'Boards'] = r.boards;
        out[strategy + 'AvgTopTier'] = r.avgTop;
    }
    out.minerTypical = minerPerMin(MINER_PLAYERS.typical);
    out.minerStrong = minerPerMin(MINER_PLAYERS.strong);
    return out;
}

const med = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const r2 = x => Math.round(x * 100) / 100;

// ---------------------------------------------------------------------------
// The bot runs INSIDE the game sandbox (it is stringified and evaluated there),
// so every name below is the game's own function or constant.
// ---------------------------------------------------------------------------
function bot(opts) {
    // A quick 15-second merge every 10 minutes of crates. Ore Merge pays more per minute than the
    // Miner did, so the same tokens the balance was tuned on take much less time.
    const MERGE_EVERY_SEC = opts.mergeEvery, MERGE_BREAK_SEC = opts.mergeBreak, MERGE_THINK = opts.mergeSpeed;
    const hasWorlds = typeof WORLDS !== 'undefined';
    const T = { t: 0 };
    let crateTime = 0;           // seconds of crate play since the last Ore Merge break
    let quenches = 0, breaks = 0;

    // Quenching (World 2+): spend Frost on locked gear. A MAXED line raises its stat's cap,
    // so the bot finishes the line closest to MAXED first (capped stats before damage;
    // sell > luck > Double Shot on ties). Saves up when the next one costs too much.
    const QUENCH_ORDER = { sell: 0, luck: 1, dshot: 2, dmg: 3 };
    function quenchAll() {
        if (!opts.quench || typeof quenchGear !== 'function') return;
        for (;;) {
            const lines = [];
            state.gear.forEach(g => g.perks.forEach((p, i) => { if (canQuench(g, i)) lines.push({ g, i, p }); }));
            lines.sort((a, b) => (a.p.stat === 'dmg') - (b.p.stat === 'dmg') || b.p.q - a.p.q || QUENCH_ORDER[a.p.stat] - QUENCH_ORDER[b.p.stat]);
            const next = lines[0];
            if (!next || quenchCost(next.p.q) > (state.frost || 0)) return;
            if (!quenchGear(next.g.uid, next.i)) return;
            quenches++;
        }
    }
    function lockedLines() { return state.gear.filter(isLocked).flatMap(g => g.perks.filter(p => !p.cursed)); }

    function crateList() { return CRATES.filter(crateUnlocked).sort((a, b) => a.price - b.price); }
    function bestCrate() { const l = crateList(); return l[l.length - 1]; }
    function score(g) {          // the bot's taste: economy first
        let s = 0;
        g.perks.forEach(p => {
            const v = perkValue(g, p);
            s += p.stat === 'luck' ? v * 1.5 : p.stat === 'sell' ? v / 60 : p.stat === 'dshot' ? v / 60 : v / 100;
        });
        return s;
    }
    function bestEquip() {
        SLOTS.forEach(s => {
            const c = state.gear.filter(g => ITEMS[g.id].slot === s.id).sort((a, b) => score(b) - score(a));
            state.equipped[s.id] = c[0] ? c[0].uid : null;
        });
        recalcStats();
    }
    function trimGear() {
        const eq = new Set(Object.values(state.equipped));
        state.gear = state.gear.filter(g => {
            if (eq.has(g.uid) || isLocked(g)) return true;
            state.credits += sellPrice(ITEMS[g.id], g);
            return false;
        });
    }
    function buyStuff() {
        let go = true;
        while (go) {
            go = false;
            for (const u of UPGRADES) {
                if (u.max !== undefined && upgradeLevel(u.id) >= u.max) continue;
                const c = upgradeCost(u);
                if (u.currency === 'credits' && c < state.credits * 0.05) { state.credits -= c; state.upgrades[u.id] = upgradeLevel(u.id) + 1; go = true; }
                if (u.currency === 'tokens' && c <= state.tokens) { state.tokens -= c; state.upgrades[u.id] = upgradeLevel(u.id) + 1; go = true; }
            }
        }
        recalcStats();
    }
    function spendRP() {
        const order = ['memory', 'start', 'market', 'power', 'luck', 'miner'];
        let go = true;
        while (go) {
            go = false;
            for (const id of order) {
                const u = PERM_UPGRADES.find(x => x.id === id);
                if (!u || (u.max !== undefined && permLevel(id) >= u.max)) continue;
                const c = Math.floor(u.baseCost * Math.pow(u.costMult, permLevel(id)));
                if (c <= state.rp) { state.rp -= c; state.perms[id] = permLevel(id) + 1; go = true; break; }
            }
        }
    }
    function pickCrate() {
        const n = openCount(), l = crateList();
        for (let i = l.length - 1; i >= 0; i--) if (state.credits >= cratePrice(l[i]) * n * 3) return l[i];
        for (let i = l.length - 1; i >= 0; i--) if (state.credits >= cratePrice(l[i])) return l[i];
        return l[0];
    }
    function easyNow() {        // money no longer the limit
        const b = bestCrate();
        return state.credits >= cratePrice(b) * openCount() * 3;
    }
    function breakOnce() {
        const crate = pickCrate();
        state.activeCrate = crate.id;
        const hp = typeof crateHp === 'function' ? crateHp(crate) : crate.hp;
        const clicks = Math.ceil(hp / stats.power);
        const count = affordableCount(crate);
        state.credits -= cratePrice(crate) * count;
        const take = () => {
            const item = rollItemDef(crate, stats.luck);
            if (isCool(item)) state.gear.push(rollGear(item));
            else state.credits += Math.max(1, Math.round(baseValue(item) * stats.sell));
            if (typeof dropExtras === 'function') dropExtras(crate);
        };
        for (let i = 0; i < count; i++) { take(); if (Math.random() * 100 < stats.dshot) take(); }
        if (state.gear.length > 40) { bestEquip(); trimGear(); }
        if (++breaks % 20 === 0) { quenchAll(); recalcStats(); }
        let dt = clicks / opts.cps + opts.overhead;
        crateTime += dt;
        // Ore Merge break (the board carries over between breaks).
        if (typeof playMerge === 'function' && crateTime >= MERGE_EVERY_SEC) {
            crateTime = 0;
            dt += playMerge('think', MERGE_BREAK_SEC, MERGE_THINK).seconds;
        }
        return dt;
    }
    function lockBest() {
        state.gear.forEach(g => { if (!g.bound) g.keep = false; });
        const free = state.gear.filter(g => !g.bound).sort((a, b) => score(b) - score(a));
        let room = keepSlots() - state.gear.filter(g => g.keep || g.bound).length;
        for (const g of free) { if (room <= 0) break; g.keep = true; room--; }
    }

    // ---- set up the starting state ----
    state = defaultState();
    state.ascensions = opts.ascensions;
    state.shardPerms = Object.assign({}, opts.shardPerms);
    state.rp = 3 * (state.shardPerms.echo || 0);
    // Shop upgrades reset on ascend; Eternal Core keeps the token ones
    // (only a quarter of Parallel Processing, rounded down, when the ascend enters a new world).
    state.upgrades = state.shardPerms.core ? { multi: opts.ascensions >= 2 ? 2 : 9, speed: 5 } : {};
    if (typeof worldCrates === 'function') state.activeCrate = worldCrates()[0].id;
    (opts.carry || []).forEach(spec => {
        state.gear.push({ uid: state.nextUid++, id: spec.id, perks: spec.perks, keep: true, bound: true });
    });
    if (typeof state.lockSlots !== 'undefined' || opts.carry) state.lockSlots = 4;
    spendRP(); bestEquip();

    const segs = [];          // [{ dur, easy }] one per rebirth
    let segStart = 0, easyAt = null;
    while (state.rebirths < MAX_REBIRTHS && T.t < opts.limit) {
        T.t += breakOnce();
        if (easyAt === null && easyNow()) easyAt = T.t;
        if (Math.random() < 0.05) buyStuff();
        if (state.credits >= rebirthCost()) {
            const dur = T.t - segStart;
            segs.push({ dur, easy: easyAt === null ? 0 : (T.t - easyAt) / dur });
            bestEquip(); trimGear(); quenchAll(); lockBest();
            const before = state.rebirths;
            doRebirth();
            if (state.rebirths === before) throw new Error('doRebirth refused at ' + progressLabel());
            spendRP(); bestEquip();
            segStart = T.t; easyAt = null;
            if (opts.fresh) break;   // a fresh player: only the first run matters
        }
    }
    const ll = lockedLines();
    return { segs, total: T.t, capped: T.t >= opts.limit, quenches,
             endQ: ll.length ? ll.reduce((a, p) => a + Math.min(1, p.q), 0) / ll.length : 0,
             maxedLines: ll.filter(p => p.q >= 1).length };
}

// Build a locked carry item from World-1 ids with a set number of lines and quality.
function makeCarry(g, id, lines, q) {
    return g.run(`(() => {
        const item = ITEMS[${JSON.stringify(id)}];
        const ranges = PERK_RANGES[item.rarity];
        const main = SLOT_PERK[item.slot];
        const order = [main, 'sell', 'luck', 'dshot', 'dmg'].filter((s, i, a) => a.indexOf(s) === i);
        const want = item.slot === 'knife' ? ${lines} + 1 : ${lines};
        return order.slice(0, want).map((stat, i) => {
            let [lo, hi] = ranges[stat];
            if (i === 0 && item.slot === 'knife') { lo *= KNIFE_PERK_MULT; hi *= KNIFE_PERK_MULT; }
            const v = lo + (hi - lo) * ${q};
            return { stat, v: stat === 'luck' ? Math.round(v * 100) / 100 : Math.round(v * 10) / 10, q: ${q} };
        });
    })()`);
}

function loadoutFor(g, world, loadout) {
    // An A1 player carries the gear they locked at A0 (locked gear survives ascending).
    if (loadout === 'empty') return [];
    // great = the best lines that world can roll (3 from World 2 on); typical = average.
    const lines = loadout === 'great' ? (world >= 2 ? 3 : 1) : (world >= 3 ? 2 : 1);
    // World 3's typical player arrives with gear quenched through A2 (A2_END_Q).
    const q = loadout === 'great' ? 0.8 : world >= 3 ? A2_END_Q : 0.33;
    return CARRY_IDS.filter(id => g.run(`!!ITEMS[${JSON.stringify(id)}]`))
        .map(id => ({ id, perks: makeCarry(g, id, lines, q) }));
}

function scenario({ world, player, loadout, runs = 20, fresh = false, core = false, quench = true }) {
    const res = [];
    for (let i = 0; i < runs; i++) {
        const g = loadGame();
        // SIM_OVERRIDE: JS run in the game before playing, for trying settings
        // without editing index.html (e.g. 'setCrateProfit(1.05)').
        if (process.env.SIM_OVERRIDE) g.run(process.env.SIM_OVERRIDE);
        const carry = fresh ? [] : loadoutFor(g, world, loadout);
        const opts = {
            ...PLAYERS[player], fresh, carry, quench, limit: LIMIT_H * 3600, mergeSpeed: MERGE_PLAYERS.think, mergeEvery: MERGE_EVERY_SEC, mergeBreak: MERGE_BREAK_SEC,
            ascensions: fresh ? 0 : (world === 1 ? 1 : world),
            shardPerms: fresh ? {} : Object.assign({}, SHARDS_BY_WORLD[world], core ? { core: 1 } : {})
        };
        g.run(`var playMerge = ${playMerge.toString()};`);
        res.push(g.run(`(${bot.toString()})(${JSON.stringify(opts)})`));
    }
    const segDur = k => med(res.map(r => (r.segs[k] ? r.segs[k].dur : r.total) / 3600));
    const later = [1, 2, 3, 4].map(segDur);
    return {
        world, player, loadout: fresh ? 'fresh' : loadout, quench,
        firstRunH: r2(segDur(0)),
        laterRebirthH: fresh ? null : r2(med(later)),
        totalH: r2(med(res.map(r => r.total / 3600))),
        easyShare: r2(med(res.flatMap(r => r.segs.map(s => s.easy)))),
        hitLimit: res.filter(r => r.capped).length,
        quenches: med(res.map(r => r.quenches)),
        endQ: r2(med(res.map(r => r.endQ))),
        maxedLines: med(res.map(r => r.maxedLines))
    };
}

// Share of knives from a world's top crate that roll sell + luck + damage,
// and the share where all three are q >= 0.7.
function rarity(world, samples = 1000000) {
    const g = loadGame();
    return g.run(`(() => {
        state.ascensions = ${world === 1 ? 1 : world};
        const list = CRATES.filter(crateUnlocked).sort((a, b) => a.price - b.price);
        const top = list[list.length - 1];
        const knives = top.itemIds.map(id => ITEMS[id]).filter(it => it.slot === 'knife' && isCool(it));
        let three = 0, good = 0;
        for (let i = 0; i < ${samples}; i++) {
            const gear = rollGear(knives[i % knives.length]${world > 1 ? ', ' + world : ''});
            const has = s => gear.perks.find(p => p.stat === s);
            const a = has('sell'), b = has('luck'), c = has('dmg');
            if (a && b && c) { three++; if (a.q >= 0.7 && b.q >= 0.7 && c.q >= 0.7) good++; }
        }
        return { crate: top.id, p3stat: three / ${samples}, p3statGood: good / ${samples} };
    })()`);
}

// Reflection economy: EV of farming junk for dust, and how often a player
// who reflects until 5 stars (or a break) gets there.
function reflectStats(trials = 200000) {
    const g = loadGame();
    if (!g.run(`typeof reflectGear === 'function'`)) return null;
    return g.run(`(() => {
        state.ascensions = 3;
        recalcStats();
        confirm = () => true;
        const leg = Object.values(ITEMS).find(it => it.rarity === 'legendary' && it.slot === 'charm');
        // 1) junk farming: reflect an average single-line legendary once
        let dustNet = 0;
        for (let i = 0; i < ${trials}; i++) {
            state.dust = REFLECT_COST; state.wards = 0;
            const gear = rollGear(leg, 1); gear.perks.forEach(p => { p.q = 0.33; });
            state.gear = [gear];
            const r = reflectGear(gear.uid);
            dustNet += state.dust - REFLECT_COST;
        }
        // 1b) the same junk quenched to MAXED first (quench first, then reflect)
        let maxedNet = 0;
        for (let i = 0; i < ${trials}; i++) {
            state.dust = REFLECT_COST; state.wards = 0;
            const gear = rollGear(leg, 1); gear.perks.forEach(p => { p.q = 1; });
            state.gear = [gear];
            reflectGear(gear.uid);
            maxedNet += state.dust - REFLECT_COST;
        }
        // 2) push to 5 stars
        let made = 0;
        const knife = Object.values(ITEMS).find(it => it.rarity === 'ascended' && it.slot === 'knife');
        for (let i = 0; i < ${trials / 10}; i++) {
            const gear = rollGear(knife, 3); state.gear = [gear]; state.wards = 0;
            while (true) {
                state.dust = REFLECT_COST;
                const r = reflectGear(gear.uid);
                if (r === 'shatter' || !state.gear.length) break;
                if ((gear.stars || 0) >= 5) { made++; break; }
            }
        }
        return { junkFarmEV: dustNet / ${trials}, maxedJunkEV: maxedNet / ${trials}, pStar5: made / ${trials / 10} };
    })()`);
}

// ---------------------------------------------------------------------------
function check() {
    const g = loadGame();
    const hasWorlds = g.run(`typeof WORLDS !== 'undefined'`);
    const hasLines = g.run(`typeof LINE_ODDS !== 'undefined'`);
    const fails = [], lines = [];
    const want = (ok, label, value) => { lines.push(`${ok ? 'PASS' : 'FAIL'}  ${label}: ${JSON.stringify(value)}`); if (!ok) fails.push(label); };

    const fresh = scenario({ world: 1, player: 'normal', loadout: 'empty', fresh: true, runs: 30 });
    // Within 15% of v0.067 under this same bot: 6.05h over 60 runs (the old 3.5-4h came from a different sim).
    want(fresh.firstRunH >= 5.15 && fresh.firstRunH <= 6.95, 'World 1 fresh first run within 15% of v0.067 (normal)', fresh.firstRunH);

    const worlds = hasWorlds ? [1, 2, 3] : [1];
    const totals = {};
    for (const w of worlds) {
        const typ = scenario({ world: w, player: 'hard', loadout: 'typical' });
        const empty = scenario({ world: w, player: 'hard', loadout: 'empty' });
        const great = scenario({ world: w, player: 'hard', loadout: 'great' });
        totals[w] = typ.totalH;
        lines.push(`      world ${w} hard: typical ${JSON.stringify(typ)}`);
        if (w === 2 && g.run(`typeof quenchGear === 'function'`)) {
            // Quenching is A2's mechanic (spec 2026-12-11): a boost, not a requirement, and MAXED stays hard.
            const noQ = scenario({ world: 2, player: 'hard', loadout: 'typical', quench: false });
            const greatNoQ = scenario({ world: 2, player: 'hard', loadout: 'great', quench: false });
            lines.push(`      world 2 never quenching: total ${noQ.totalH}h; great never quenching: total ${greatNoQ.totalH}h`);
            const slow = r2(noQ.totalH / typ.totalH);
            // A boost, never a wall: typical A2 players sit near the caps and MAXED is hard, so the
            // gain is small (within noise in 2026-12-11 runs). It must never make A2 slower or OP.
            want(slow >= 0.97 && slow <= 1.2, 'World 2 quenching is a small boost (never quenching 0.97-1.20x)', slow);
            want(typ.totalH >= greatNoQ.totalH, 'Quenched typical does not beat great (never quenched)', [typ.totalH, greatNoQ.totalH]);
            want(typ.maxedLines <= 1, 'End of World 2 median 0-1 lines MAXED (MAXED is hard)', typ.maxedLines);
            want(typ.quenches >= 15 && typ.quenches <= 25, 'World 2 quenches 15-25 per playthrough', typ.quenches);
            lines.push(`INFO  World 2 end-of-A2 locked line quality ${typ.endQ} (A2_END_Q is ${A2_END_Q})`);
        }
        lines.push(`      world ${w} hard: empty total ${empty.totalH}h, great total ${great.totalH}h`);
        want(typ.easyShare <= 0.2, `World ${w} easy stretch <= 20%`, typ.easyShare);
        const ratio = r2(empty.totalH / great.totalH);
        want(ratio >= 2 && ratio <= 3, `World ${w} great vs empty build 2-3x`, ratio);
        if (w >= 2) {
            // Every run climbs the same ladder from zero, so a first run can't be 3-4x a later
            // one (ruling, Task 8): it sits in the same band, and whole-world time grows instead.
            // World 2 was made shorter on purpose (2026-12-10: cheaper tokens, higher caps; players found A2
            // a long grind of the same thing). World 3 keeps its original pace.
            const band = w === 2 ? { first: [25, 60], later: [25, 40] } : { first: [35, 75], later: [45, 60] };
            want(typ.firstRunH >= band.first[0] / 60 && typ.firstRunH <= band.first[1] / 60, `World ${w} first run ${band.first[0]}-${band.first[1]}m (hard, typical)`, typ.firstRunH);
            want(typ.laterRebirthH >= band.later[0] / 60 && typ.laterRebirthH <= band.later[1] / 60, `World ${w} later rebirths ${band.later[0]}-${band.later[1]}m`, typ.laterRebirthH);
            want(r2(empty.totalH / typ.totalH) <= 3, `World ${w} empty <= 3x typical`, r2(empty.totalH / typ.totalH));
        }
    }
    if (hasWorlds) want(totals[2] >= totals[1] * 1.1, 'World 2 at least 10% longer than World 1 (A1)', [totals[1], totals[2]]);
    if (hasWorlds) want(totals[3] >= totals[2] * 1.15, 'World 3 at least 15% longer than World 2', [totals[2], totals[3]]);
    if (hasWorlds) {
        const core = scenario({ world: 2, player: 'hard', loadout: 'typical', core: true, runs: 10 });
        lines.push(`INFO  World 2 with Eternal Core (quarter of Parallel Processing kept): first ${core.firstRunH}h, later ${core.laterRebirthH}h, total ${core.totalH}h`);
    }
    if (hasLines) {
        const rr = rarity(2, 400000);
        want(rr.p3stat >= 1 / 400 && rr.p3stat <= 1 / 200, 'sell+luck+dmg knife ~1 in 300', rr.p3stat);
        want(rr.p3statGood <= 1 / 10000, 'good god knife <= 1 in 10,000', rr.p3statGood);
    } else lines.push('SKIP  rarity targets (multi-stat rolls not built yet)');
    const rf = reflectStats();
    if (rf) {
        want(rf.junkFarmEV < 0, 'junk farming loses dust', rf.junkFarmEV);
        if (rf.maxedJunkEV !== undefined) want(rf.maxedJunkEV < 0, 'quench-then-reflect junk still loses dust', rf.maxedJunkEV);
        lines.push(`INFO  P(reach 5 stars) = ${rf.pStar5}`);
    } else lines.push('SKIP  reflection targets (reflections not built yet)');

    const m = mergeRates(120);
    lines.push(`INFO  Ore Merge tokens/min (World 1, no upgrades): casual ${m.think} (top ore ${m.thinkAvgTopTier}), expert ${m.expert} (top ${m.expertAvgTopTier}), mash ${m.mash}; old Miner typical ${m.minerTypical}, strong ${m.minerStrong}`);
    want(m.think > m.minerTypical * 1.2, 'Casual Ore Merge pays over a combo-250 Miner run', [m.think, m.minerTypical]);
    want(m.mash < m.think * 0.5, 'Mashing random keys earns under half of casual play', [m.mash, m.think]);
    want(m.expert < m.think * 5, 'A 2048 expert earns under 5x a casual player (no jackpot boards)', [m.expert, m.think]);
    console.log(lines.join('\n'));
    console.log(fails.length ? `\n${fails.length} target(s) missed` : '\nAll targets met');
    process.exit(fails.length ? 1 : 0);
}

if (require.main === module) {
    if (arg('check')) check();
    else if (arg('rarity')) console.log(JSON.stringify(rarity(+arg('world', 2), +arg('samples', 1000000))));
    else if (arg('reflect')) console.log(JSON.stringify(reflectStats()));
    else if (arg('merge')) console.log(JSON.stringify(mergeRates(+arg('minutes', 60))));
    else {
        const out = scenario({
            world: +arg('world', 1), player: arg('player', 'hard'), loadout: arg('loadout', 'empty'),
            runs: +arg('runs', 20), fresh: !!arg('fresh'), core: !!arg('core'), quench: !arg('no-quench')
        });
        console.log(JSON.stringify(out));
    }
}

module.exports = { scenario, rarity, reflectStats, mergeRates };
