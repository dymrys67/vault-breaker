# Quenching Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Quenching as World 2's required mechanic: Frost drops from paid crates and is spent to raise a locked item's stat line toward MAXED, with a small chance of cracking it back.

**Architecture:** All game code lives in the single inline script of `index.html`, next to the Reflection code (constants near `REFLECT_ODDS`, functions near `reflectGear`, the UI near `reflectButton`). `tools/sim.js` gets a quenching bot and new `--check` targets. The numbers are tuned last, against those targets.

**Tech Stack:** Plain JS in one HTML file (Tailwind classes, lucide icons). `node:test` through `tools/load-game.js`, a vm sandbox where `confirm` returns true and `setTimeout` is a no-op.

**Spec:** `docs/superpowers/specs/2026-12-11-quenching-design.md`

## Global Constraints

- `index.html` must stay ASCII-only (`node tools/check-ascii.js index.html`). Use HTML entities, never raw Unicode.
- The offline copy `../Vault Breaker reformed v0.067.html` must be byte-identical to `index.html` (`cp`, then `cmp`).
- Keep the UI look: no new tabs or screens. Quenching lives on gear cards and in the header.
- Study mode and its warning text stay untouched.
- Patch scripts normalize CRLF to LF, write the file back with its original line endings, and throw unless a match is unique.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Nothing is pushed without the owner's go-ahead.
- Spec numbers to start from:
  - step 0.25-0.40 of the gap to MAXED;
  - crack chance 10% at q=0, rising to 30% near MAXED;
  - a crack takes off 0.05-0.10 q;
  - cost about 4x from a fresh line to a near-MAXED one;
  - about 15-25 quenches per A2 playthrough.
- Never goes past MAXED. Never adds or removes lines. Only locked Legendary+ items in World 2+. Never on an item that has been reflected.

## Review Focus

1. **A line with q already >= 1** (a MAXED roll or a blessed line past it) must show no quench button, and `quenchGear` must refuse it. It must never pull a blessed 1.07 back down to 1.
2. **The knife's main line** is 1.5x its range. After a quench, `v` must come from `perkRange`, not `PERK_RANGES`, or knives lose damage.
3. **Old A3 saves:** an item with stars or a cursed line, and no `reflected` flag, must count as reflected.
4. **Unlocking a quenched item** keeps its quality, but it can't be quenched again until it's re-locked. Its sell price reads the raised q, which is allowed: unlocked gear is wiped on rebirth.
5. **Frost on a save edited to NaN or a negative number** must load as 0, like Mirror Dust does today.

Tests for each are in Task 1.

---

### Task 1: Frost and the quench rules

**Files:**
- Modify: `index.html` (constants after `WARD_DROP_CHANCE`; functions after `reflectGear`; `dropExtras`; `blessGear`/`curseGear`/the warded branch of `reflectGear`; `defaultState`; the number-sanitising line `['dust', 'wards'].forEach`; `foreverFields`)
- Test: `tests/quench.test.js` (new)

**Interfaces:**
- Produces:
  - Constants: `FROST_DROP_CHANCE`, `QUENCH_BASE_COST`, `QUENCH_COST_GROWTH` (cost multiplier at q=1, start 3, i.e. 4x), `QUENCH_STEP = [0.25, 0.40]`, `QUENCH_CRACK = [0.10, 0.30]` (at q=0 and at q=1), `QUENCH_CRACK_LOSS = [0.05, 0.10]`, `QUENCH_SNAP = 0.03`.
  - `state.frost: number` (default 0, kept forever).
  - `wasReflected(gear) -> bool`: true if `gear.reflected || gear.stars > 0 || any perk is cursed`.
  - `canQuench(gear, i) -> bool`: World 2+, Legendary+, `isLocked(gear)`, `!wasReflected(gear)`, the perk exists, is not cursed, and has `q < 1`.
  - `quenchCost(q) -> int`: `Math.round(QUENCH_BASE_COST * (1 + QUENCH_COST_GROWTH * q))`.
  - `crackChance(q) -> number`: linear between `QUENCH_CRACK[0]` and `QUENCH_CRACK[1]`.
  - `quenchGear(uid, i) -> 'quench' | 'crack' | null`: confirm (cost, crack %, current %), spend Frost, roll, update `q` and `v`, `recalcStats()`, `saveGame()`. Returns null if blocked, unaffordable, cancelled, or while `spinning || answering`.
  - `dropExtras(crate)` returns `{ dust, wards, frost }`.
- Consumes: `perkRange`, `roundPerk`, `randBetween`, `isLocked`, `isCool`, `currentWorld`, `worldCrates`, `cratePrice`.

- [ ] **Step 1: Write the failing tests** in `tests/quench.test.js`.

  Set up a World 2 player (`state.ascensions = 2`) with one locked Legendary charm (`uid 1`, `keep: true`, perks `[{ stat: 'sell', v, q: 0.3 }]`), `state.frost = 1000`, and `recalcStats()`. Force rolls with `Math.random = () => r`, as `tests/reflect.test.js` does. Tests:

  - `frost never drops in World 1 or from the free crate`: with `Math.random = () => 0`, `dropExtras(worldCrates()[0]).frost === 0` in W2, and `0` from a paid crate in W1.
  - `frost drops from paid crates in World 2+, more from pricier ones`: with `Math.random = () => 0`, the top crate's frost is greater than the cheapest paid crate's, and both are > 0, in W2 and W3.
  - `frost survives rebirth and ascension`: set `state.frost = 77`, then `doRebirth()` with enough credits; still 77. Same after `doAscend()`, or by checking that `foreverFields().frost === 77`.
  - `a quench raises q toward 1 and spends frost`:
    - Force r = 0.99, so no crack and the step is at the top of its band.
    - `quenchGear(1, 0) === 'quench'`.
    - The new q is `0.3 + 0.7 * 0.40`, within 1e-9.
    - Frost has gone down by `quenchCost(0.3)`.
    - `v` equals `roundPerk('sell', lo + (hi - lo) * q)` from `perkRange`.
  - `a knife's main line uses the 1.5x range`: on a locked Legendary knife, after a quench, `v` matches `perkRange(gear, SLOT_PERK.knife)`, which is 1.5x the plain range.
  - `a line near the top snaps to MAXED`: with q = 0.96 and r = 0.99, q becomes exactly 1.
  - `MAXED or blessed lines can't be quenched`: q = 1 and q = 1.07 both give `canQuench === false`, `quenchGear` returns null, and q is unchanged.
  - `a crack lowers q a little and keeps the item`: with q = 0.5 and r = 0 (crack), q becomes `0.5 - 0.10`, within 1e-9. `state.gear.length` and the line count are unchanged. A crack at q = 0.02 floors at 0.
  - `cost and crack chance rise with quality`: `quenchCost(0.9) > quenchCost(0.1)`, `quenchCost(1) ~= 4 * quenchCost(0)` (within rounding), `crackChance(0) === 0.10` and `crackChance(1) === 0.30`.
  - `can't quench without enough frost`: with `state.frost = 0`, the result is null and nothing changes.
  - `blocked cases`, each with `canQuench === false`:
    - World 1;
    - an unlocked item;
    - an Epic item;
    - a cursed line;
    - `gear.reflected = true`;
    - an old-save item with `stars: 2` and no flag;
    - an old-save item with a cursed line and no flag.
  - `reflecting marks the item`: in W3, with `state.dust = REFLECT_COST * 3` and forced bless, curse and ward outcomes, `gear.reflected === true` after each.
  - `caps still hold after heavy quenching`: in W2, with 4 locked sell/luck items all quenched to 1 (loop quench with r = 0.99), `stats.sell <= 1 + WORLDS[1].caps.sell` and `stats.luck <= 1 + WORLDS[1].caps.luck`.
  - `bad saved frost loads as 0`: save a state with `frost: -5` and another with `frost: 'x'`, then load; `state.frost === 0`. Use the same save and load path `tests/migration.test.js` uses.

- [ ] **Step 2: Run** `node --test tests/quench.test.js`.
  Expected: every test FAILS with a ReferenceError or a missing property, not a syntax error.

- [ ] **Step 3: Implement it in `index.html`.**
  - Add the constants listed above, with `FROST_DROP_CHANCE = 0.01` and `QUENCH_BASE_COST = 10` as starting values (Task 3 tunes them).
  - In `dropExtras`:
    - Only in `currentWorld() >= 2` and `cratePrice(crate) > 0`, roll `FROST_DROP_CHANCE`.
    - On a hit, the amount is `1 + rung + rand(0..2)`, the same formula as dust.
    - Add it to `state.frost` and return it as `frost`.
    - Keep the existing World 3 dust and ward logic as it is, behind its own `currentWorld() < 3` check.
  - Set `gear.reflected = true` in `blessGear`, in `curseGear`, and in the warded branch of `reflectGear`.
  - Add `frost: 0` to `defaultState`, add `'frost'` to the dust/wards sanitising list, and add `frost: state.frost || 0` to `foreverFields`.
  - The quench roll: `r = Math.random()`. If `r < crackChance(q)`, it cracks: `q = max(0, q - randBetween(...QUENCH_CRACK_LOSS))`. Otherwise `q = q + (1 - q) * randBetween(...QUENCH_STEP)`, then snap to 1 if `1 - q < QUENCH_SNAP`. Then set `v = roundPerk(stat, lo + (hi - lo) * q)` from `perkRange`.
  - The confirm text: ``Quench ${PERKS[stat].name} on ${item.name} for ${cost} Frost?\n\nNow ${pct}%. Crack chance ${crack}% (a crack knocks it back a little).``

- [ ] **Step 4: Run** `node --test tests/*.test.js`.
  Expected: all pass, including the 110 existing tests.

- [ ] **Step 5: Commit** `index.html` and `tests/quench.test.js` with the message "Quenching rules: Frost drops and quenchGear".

### Task 2: Quench button, header and copy

**Files:**
- Modify: `index.html`, in these places:
  - `perkLines`;
  - a new `quenchClick`, next to `reflectClick`;
  - the header block after `header-tokens`;
  - `updateHUD`;
  - `showDrops`;
  - the CSS flash classes;
  - World 2's `desc`;
  - the top patch-notes card.
- Test: `tests/quench.test.js` (add to it)

**Interfaces:**
- Consumes: `canQuench`, `quenchGear`, `quenchCost`, `crackChance`, `state.frost` from Task 1.
- Produces: `quenchClick(uid, i)`, CSS class `flash-frost`, element ids `header-frost-box` and `header-frost`.

- [ ] **Step 1: Write the failing tests.**
  - `gear card shows a quench button only where it can be used`:
    - In W2, a locked item with q 0.3 and q 1 lines: `renderGearTab(el)` gives `el.innerHTML` exactly one `quenchClick(1, 0)` and no `quenchClick(1, 1)`.
    - In W1, there is none.
    - On an unlocked item, there is none.
  - `drops popup lists frost`: `showDrops({ dust: 0, wards: 0, frost: 3 })` puts `+3 Frost` in `document.getElementById('spin-drop').innerHTML`.
  - `World 2 description mentions quenching`: `/quench/i.test(WORLDS[1].desc)`.

- [ ] **Step 2: Run** `node --test tests/quench.test.js`.
  Expected: the 3 new tests fail.

- [ ] **Step 3: Implement it.**
  - **Quench button in `perkLines`:** in non-compact mode, if `canQuench(gear, i)`, put a small button before the `%` label. It uses lucide `snowflake` at `w-3 h-3`, with sky colours (`text-sky-300`, greyed `text-gray-700` and `disabled` when Frost < cost). Its title is ``Quench for ${cost} Frost - ${crack}% crack chance``. `perkLines` needs the perk index, so map with `(p, i)`.
  - **`quenchClick(uid, i)`:** calls `quenchGear`. On 'quench' it runs `flashScreen('flash-frost')`; on 'crack' it runs `flashScreen('flash-white')` and `alert(`${name} cracked. ${statName} slipped back a little.`)`. Then `updateHUD(); rerenderSidebar();`.
  - **CSS:** `.flash-frost { background-color: rgba(125, 211, 252, 0.45); }`.
  - **Header:** a `header-frost-box` block (hidden in World 1), built like the Dust block. Its label is "Frost", its value is `text-sky-300`, its icon is `snowflake`, and its title is "Frost: spend it to Quench locked gear in the Gear tab". `updateHUD` toggles it with `currentWorld() < 2` and sets `header-frost`.
  - **`showDrops`:** also lists `+N Frost` and returns early only when all three are 0. In `breakCrate`, `extras` adds `frost: 0` and sums `drop.frost`.
  - **World 2 `desc`:** `'A frozen world. Items roll extra stat lines, and you can Quench locked gear with Frost to push its rolls toward MAXED.'`
  - **Patch notes:** a new top card, "NEW IN A2: QUENCHING", with the `snowflake` icon and sky border, saying:
    - Frost drops from paid crates in A2 and later, and it lasts forever.
    - In the Gear tab, click the snowflake on a locked Legendary+ item's line to push that roll toward MAXED.
    - Higher rolls cost more, and a quench can crack the line back a little. Nothing is ever destroyed.
    - Quenching never goes past MAXED. Only A3's bless does that.
    - Quench first: once an item has been reflected, it can't be quenched.
    - A2 is balanced around quenching.

- [ ] **Step 4: Run** `node --test tests/*.test.js`.
  Expected: all pass. Then in the browser preview, set `state.ascensions = 2; state.frost = 500`, lock a Legendary item, and open the Gear tab. Check that the snowflake shows, that a click flashes and the % goes up, that the header shows Frost, and that the console has no errors. Take a screenshot.

- [ ] **Step 5: Commit** with the message "Quenching UI: snowflake button, Frost in header, patch notes".

### Task 3: Sim quenching and tuning

**Files:**
- Modify: `tools/sim.js` (`bot`, `scenario`, `loadoutFor`, `check`, `reflectStats`)
- Modify: `index.html` (the tuned constants, World 2 and World 3 `WORLDS` entries if needed)

**Interfaces:**
- Consumes: `quenchGear`, `canQuench`, `quenchCost`, `state.frost`.
- Produces:
  - `scenario({ ..., quench = true })`, returning extra fields `quenches` (median quenches per playthrough), `endQ` (median average q of locked lines at the end), and `maxedLines` (median count of q >= 1 locked lines at the end).
  - The constant `A2_END_Q` in `sim.js`.

- [ ] **Step 1: Teach the bot to quench.**
  - `opts.quench` defaults to true.
  - After every 20th `breakOnce`, and right before `lockBest` at each rebirth, a `quenchAll()` spends Frost on locked gear while it can afford a line.
  - It picks the line by stat order sell > luck > dshot > dmg, then the lowest q. It skips any line with `!canQuench`.
  - It counts quenches.
  - `quenchGear` calls `confirm`, which the sandbox already stubs to true.
  - `breakOnce` already calls `dropExtras`, so Frost accrues with no other change.

- [ ] **Step 2: Add the checks.** Run each World with quenching. Then add these, each an extra scenario where needed:
  - `World 2 never quenching 1.3-1.6x slower`: W2 typical with `quench: false`, total over the quenching typical total.
  - `Quenched typical does not beat great`: W2 typical (quenching) total is at least the W2 great total with `quench: false`.
  - `End of World 2 about 1-2 lines MAXED`: the typical `maxedLines` is between 1 and 2.
  - `World 2 quenches 15-25 per playthrough`: from the typical `quenches`.
  - `Quench-then-reflect junk still loses dust`: in `reflectStats`, also run the junk loop with the line at q = 1, and require `junkFarmEV < 0` for it too.
  - **World 3 baseline:** `loadoutFor(g, 3, 'typical')` uses `q = A2_END_Q` instead of 0.33. Set `A2_END_Q` from the W2 typical `endQ` printed by the sim, rounded to 2 decimals, and comment it with the date.
  - Keep every existing target and band unchanged.

- [ ] **Step 3: Run** `node tools/sim.js --check` and record the numbers.
  Expected at first: the World 2 bands likely fail, because quenching makes A2 too fast.

- [ ] **Step 4: Tune the constants until `--check` passes 3 runs in a row.** In order:
  1. Get the quench count into 15-25 with `FROST_DROP_CHANCE` and `QUENCH_BASE_COST`.
  2. Get MAXED lines into 1-2 with `QUENCH_COST_GROWTH` and `QUENCH_SNAP`.
  3. Put World 2 back in its 25-40 min band and the 1.3-1.6x no-quench ratio with World 2 `profit` and `hpMult`.
  4. Restore World 3 to 45-60 min with its `rebirthMult` or `profit`.

  Use `SIM_HTML=<copy>` for trying variants. The recurring flaky checks may miss by noise only, as before: the "~1 in 300" knife, "great vs empty 2-3x", and "merge > 1.2x Miner". A tuned change must not push any of them out of band in 2 of 3 runs.

- [ ] **Step 5: Run** `node --test tests/*.test.js`. If tuning moved them, update the World 2 numbers in `tests/worlds.test.js` and `tests/caps.test.js`. Update the spec's "Balance" section with the final numbers. Commit `tools/sim.js`, `index.html`, the tests and the spec with the message "Quenching balance: sim bot quenches, A2/A3 retuned".

### Task 4: Ship check

**Files:**
- Modify: `../Vault Breaker reformed v0.067.html` (copy)

- [ ] **Step 1:**
  - Run `node tools/check-ascii.js index.html`. Expected: `OK`.
  - Run `cp index.html "../Vault Breaker reformed v0.067.html" && cmp ...`. Expected: no output.
- [ ] **Step 2: Whole-branch review** of `23e80d8..HEAD` by a fresh reviewer, checking the Review Focus list above. Fix Critical and Important findings test-first.
- [ ] **Step 3:**
  - `git fetch` and confirm that `HEAD..origin/main` is empty; if it isn't, pull Joseph's commits first.
  - Ask the owner before any push.
