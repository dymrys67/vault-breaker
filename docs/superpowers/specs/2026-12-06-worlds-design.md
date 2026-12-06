# Vault Breaker: Worlds, Rare Rolls and Reflections (design)

Date: 2026-12-06. Status: approved by the owner 2026-12-06.

## Why

Players at A1 R5 say the game is stale and too easy. The owner and friends found this; the 2026-12-06 sim confirmed it.

- **Easy.** Crates pay back 1.18x on average, so profit is 18% of spend. A sell-perk knife plus a charm makes crates pay back ~4.2x, which is ~18x the profit. Sim results:
  - A player who skips study mode and one-clicks crates does a whole ascension in ~20 minutes, about 4 minutes per rebirth.
  - Money grows exponentially, so no price can ever be a wall.
- **Stale.** The first run is the only time anything is new. Every later run replays the same crates with the same gear, just faster.
- **Items don't matter.** One lucky roll gets locked and carries the whole ascension. After that, nothing you pull changes anything.

What the owner wants is Grow Castle's "DCDIQ" feeling: a very rare item with the right stat lines, even with mediocre numbers, that you brag about and that stays good for the rest of the game. Rolls should also give you something to keep chasing.

## Goals

- Crates, rebirths and ascensions stay the main loop.
- Every ascension brings new content: a new world with new crates, items and art, plus one new mechanic that stays for every later world.
- Great items are genuinely rare and stay useful forever, but no single item skips the game.
- Each world is harder than the last. The same pattern continues for World 4+.
- Every number is tuned with the simulator before anything is pushed.

## Non-goals

- No side modes as the centerpiece (no dragons, boss climbs or descents). An earlier dragon-centered rework made players leave.
- No UI redesign. The layout, tabs, header and spinner stay as they are, because players like the current look. New things slot into the existing UI.
- No changes to study mode, save codes or how the leaderboard ranks (A#R#).

## Anti-goals (failure even if it "works")

- One item makes a whole world trivial again.
- Lower crates become dead weight and players sit on the top crate for hours with nothing else to do.
- Reflections that can be farmed: reflecting junk to print currency.
- Old worlds' gear becomes worthless. A god item has to stay good.

## Approaches considered

1. **Dragons / boss tiers as the hard wall.** Rejected. It moves the game away from crates, and a past dragon rework flopped.
2. **Gear-score checks on rebirth/ascension.** Rejected. Players would sit on the top crate for hours, which is boring.
3. **Tuning only (lower crate profit, perk caps, crate HP scaling).** Not enough on its own. The sim showed it makes the game slower, not harder: R2–R5 still fly, and HP is irrelevant once damage is bought.
4. **Chosen: worlds + rare multi-stat rolls + reflections + perk diminishing returns.** Each ascension is a new world, which brings back the first-run feeling. Rare rolls make items matter. Reflections give a god item somewhere to go. Diminishing returns stop any one item from breaking the economy.

## The design

### 1. Worlds

- **World 1** = A0 and A1: today's 9 crates plus the Ascendant Vault at A1. Nothing changes for current players.
- **World 2** = A2. **World 3** = A3. World N = A(N) from then on.
- Ascending moves you into the next world:
  - Credits, tokens, shop upgrades, the loot bag, rebirths, RP and rebirth upgrades reset, as they do today.
  - **Every unlocked item is wiped. Locked items survive** (see section 3).
- **Each world has its own crate lineup** of about 7–9 crates, with new names, a new art theme, and prices and values roughly 1000x the previous world. Inside a world, the flow is the same: start at the cheapest crate, climb, rebirth to R5, ascend.
- **World 1's crates are hidden once you leave World 1.** You can only open your current world's crates.
- **Remove the Eternal Cache and Genesis Core** (the A2/A3 ascension crates). Their role moves into World 2 and 3's lineups. Any of their items in a save are dropped by the existing unknown-item filter. No live player has reached A2, so nothing real is lost.
- **Each new world adds one mechanic that stays for every later world:**
  - World 2: multi-stat rolls.
  - World 3: reflections.
  - World 4+: a new mechanic each time, chosen when that world is designed.
- **World 2 and World 3 ship now.**
  - Reaching A3 R5 shows "World 4 coming soon" instead of the Ascend button.
- **Each world is harder than the last.** The challenge is a longer first run and tighter odds, not a bigger price.
- **New-world animation.** It plays right after the player confirms Ascend.
  - It's a full-screen sequence that shows the new world's name and theme colours. It is bigger than the per-rarity pull animations.
  - The OKAY button dismisses it.
  - It reuses the existing effects system (spin-fx layer and CSS keyframes).

### 2. Rolls (World 2+)

- **Number of stat lines.**
  - In World 1, items have 1 line, or 2 lines for knives (main + bonus), as today.
  - From World 2 on, every Legendary+ item rolls its line count:
    - 1 line: ~85%
    - 2 lines: ~14%
    - 3 lines: ~1%
  - Extra lines are drawn without repeats from the stats the slot doesn't already have.
- **Some combos are much rarer than others.** The extra line's stat is weighted: sell is the rarest, then luck, then Double Shot, then damage.
- **Knives stay the rare shape.** A knife's main line keeps its 1.5x multiplier.
- **Roll values lean low.**
  - Quality q is skewed, e.g. q = random², so most rolls land in the bottom third of the range.
  - The top ~0.5% of rolls snap to MAXED (today it's 2%).
  - This applies to all new rolls in every world. Items already rolled are left as they are.
- **Rarity targets** (for the sim to confirm):
  - A sell + luck + damage knife at all: ~1 in 300 knives.
  - The same knife with every line at q ≥ 0.7: ~1 in 10,000+ knives.
- **Perk ranges stay as percentages and don't grow per world.** A +40% sell line is just as useful in World 5. This is what makes a god item last.
- **No double rolls (owner).** An item never has two lines of the same stat. The chase is rare *combinations* (sell + luck + damage), not doubled lines.
- **Rarities per world (builder's call).** Every world uses the same rarity ladder (Common to Ascended) with today's PERK_RANGES. A world's crates climb that ladder again, and the price/value scale is ~1000x. New worlds don't beat old gear with bigger numbers. They beat it with more lines (World 2+) and stars (World 3+). Locked World 1 Ascended items stay strong in World 2. That's intended, because the owner wants a god pull to last, and the diminishing returns in section 4 keep it at 2-3x, not a skip.
- **Knife lines (builder's call).** The line-count roll adds lines on top of the knife's guaranteed two (main + bonus): 2 lines ~85%, 3 lines ~14%, 4 lines ~1%. A 4-line knife has every stat and is the ultimate pull. The bonus line and extra lines are weighted the same way, with sell the rarest. The weights are tuned until the rarity targets below are hit.

### 3. Locked items (replaces the Heirloom)

- **Lock slots carry through rebirths AND ascensions.** A locked item is yours for the rest of the game.
- There are up to 4 lock slots, as today. Once you've earned a slot, you keep it: slots never go down after an ascension.
- **Locked items still sell for $0.** In a new world, old-world items sell for almost nothing anyway, because values are 1000x bigger. So locking can't be used for money.
- **Remove the Heirloom** shard upgrade, Empower and Reroll.
  - Migration: refund every shard spent on them (25 for the slot plus each Empower level's cost).
  - The current heirloom item becomes a normal locked item, which means it uses a lock slot.
  - If all lock slots are already full, the heirloom item still stays locked anyway, so nobody loses it.

### 3b. One-time nerf of existing items (owner)

Only about 4 players have the game, and the owner held back the wider release until these changes landed.

- **Migration:** every perk line on every item in an existing save is cut to **10% of its current value**. For example, +160% sell becomes +16%, +1.60 luck becomes +0.16, and 40% Double Shot becomes 4%. This covers sell, luck, Double Shot and damage, on locked items and the heirloom too. Old 100%+ items stop dominating.
- **Run it once per save,** marked by a save flag. Items rolled after the update use the new roll rules and are not nerfed.
- **Patch notes** tell players about the nerf.

### 4. Diminishing returns (the economy fix)

- Total sell and luck bonuses go through a soft cap: effective bonus = cap × (1 − e^(−raw/cap)). Damage keeps working as it does today, because damage only affects clicks.
- Base crate payback (CRATE_PROFIT) is retuned together with the caps, roughly 0.95–1.05, until the sim hits the targets in section 6.
- **Target:** a full set of 4 great items makes a run about 2–3x faster than an empty set, never 18x.
- **This applies to World 1 too (builder's call).** The soft caps, the new CRATE_PROFIT and the low-leaning rolls are global, so the knife exploit is gone everywhere. World 1 keeps its original targets: the first run to Singularity is ~3.5-4 h with study mode on, and the hard case gets its own number, recorded by the sim. New world content doesn't change World 1.

### 5. Reflections (World 3+)

- **What it is.** Reflect any Legendary+ item, locked or not. It is either blessed or cursed, or it shatters.
  - **Bless:** improves one line by about +5–10% of its range (it can go past MAXED) and adds a star.
  - **Curse:** adds a visible cursed line (a negative stat, e.g. "−20% damage") or lowers a line.
  - **Shatter:** the item is destroyed.
- **Stars raise the risk.** Each bless adds a star, up to ★10. Starting odds for the sim to tune:

| Stars | Bless | Curse | Shatter |
|---|---|---|---|
| ★0 | 80% | 18% | 2% |
| ★5 | 45% | 40% | 15% |
| ★9 | 25% | 45% | 30% |

- **Cursed lines stay on the item.** The next bless removes a curse first, before it improves anything.
- **Cost.** Reflections cost **Mirror Dust**, a new World 3+ currency.
  - It drops rarely from crates.
  - It is not the same as ascension Shards; the name avoids confusion.
- **Wards.** A very rare World 3+ drop. A Ward is used up to stop one reflection from shattering.
- **Shatter refund.** A shattered item gives back Mirror Dust based on how good it was. Stat importance, highest first: sell, then luck, then Double Shot, then damage. Each line's roll quality counts as well. Rarity and star count also count.
  - **Hard rule:** the refund for a junk or average item must be well below a reflection's cost. That way, reflecting bad items to farm dust always loses dust. The sim must confirm farming is negative EV.
  - Curses give no refund.
- **Mirror Dust and Wards last forever (builder's call).** They survive rebirths and ascensions, like Shards, because the items you reflect are mostly locked forever items. The drop rate and the "farming loses dust" check are tuned with that stockpile in mind. Wards are rare enough that hoarding a few is a long-term goal, not a guarantee.
- **Balance target.** Blessing is a slight losing bet at high stars, and a ★5+ god item is extremely rare (exact rarity for the sim to report).

### 6. Simulation targets (must pass before any push)

Measure each target for two kinds of player:
- **Hard case:** no study mode, fast clicks, spinner speed upgrades.
- **Normal case:** study mode on.

| Target | Value |
|---|---|
| First run in World 2 or 3 (hard case) | ~3–4 h |
| Each later rebirth in a world (hard case) | ~45–60 min |
| Great 4-item build vs empty build | 2–3x faster, never more |
| World 3 vs World 2 | World 3 noticeably longer |
| Sell + luck + damage knife | ~1 in 300 knives |
| Same knife, all lines q ≥ 0.7 | ~1 in 10,000+ knives |
| Reflecting junk items for dust | loses dust on average |
| Easy stretch at the end of each rebirth | ≤ ~20% of that rebirth's time |

**Pacing inside a rebirth (owner, from player feedback).** Players liked that the early game felt hard and then got easy. The easy part should be a short payoff at the end, though, not most of the run.
- **"Easy stretch":** the time from the moment money stops being the limit (you can afford full batches of your world's best unlocked crate with bankroll to spare) until you rebirth.
- **Target:** at most ~20% of each rebirth, so most of a run is a climb. Tune it with the gap between the top crate's price and the rebirth cost.
- **This applies to every world, World 1 included.**

**Definitions (builder's call).**
- "First run" = R0 to R1 in that world.
- Each world is simulated with two loadouts:
  - **(a) Empty:** no locked items.
  - **(b) Typical carry:** 4 locked items with average multi-line rolls from the previous world.
- Shard upgrades are set to what a player would realistically have earned by that world.
- The time targets apply to (b). Loadout (a) must still finish in a reasonable time, at no more than ~3x of (b).

The sim lives outside the game file and loads the real config and loot code from index.html (the 2026-12-06 sim already does this).

### 7. Shards after this change

- Ascension Shards stay. They are earned per ascension and spent on Edge, Fate, Golden, Drill, Echo and Core.
- Heirloom is removed (see section 3).
- Shard upgrades are the main thing that carries over besides locked items, so the sim checks that they don't skip worlds.
- Golden Touch (+sell) goes through the same sell soft cap.

### 8. Art and content

- Each world gets about 7–9 crates. Each crate has a name, description, theme colours and an item list in the existing format.
- Cool items reuse the existing drawn icons (combat, karambit, butterfly, cleaver, gloves, pistol, charm), recoloured per crate theme.
- **Each world adds at least one newly drawn cool icon**, such as a new knife style, so the world looks new. It must hold up next to the existing drawn art.
- Item names follow the existing style.
- New rarity animations follow the existing per-rarity rules (NO_ANIMATION_IN for common-for-that-crate rarities).
- The source stays ASCII-only, the offline file stays byte-identical to the site copy, and there is no build step.

### 9. UI slots (keep the current look)

- Gear cards show multiple lines and stars ★ the same way they show perks today. Cursed lines are shown in red.
- **Reflect** is a button on a gear card, next to Lock and Sell. It asks for confirmation and shows that item's current odds.
- **Mirror Dust and Wards** appear in the header, next to tokens and shards, only from World 3 on.
- **The world name** goes next to the A#R# badge.

## Left to the builder

- Exact crate names, themes, prices and HP for World 2 and 3, within the targets above.
- The soft-cap constants, CRATE_PROFIT, the line-count odds and the q skew. Tune them with the sim.
- The exact bless, curse and shatter amounts and the Mirror Dust drop rate.
- The animation's look, within the existing effects style.
- Save migration details beyond the rules in section 3.
- Patch notes and the version bump: title, header button, patch notes and the VERSION const, all together.
