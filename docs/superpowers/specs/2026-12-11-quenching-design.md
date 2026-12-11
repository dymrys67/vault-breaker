# Quenching: A2's new mechanic (design)

Date: 2026-12-11. Status: draft, waiting on owner approval (owner decided "quench first, then reflect" 2026-12-11).

## Why

Friends say A2 (World 2, Frostbound) is boring next to A0/A1: the same loop with bigger numbers. The 2026-12-10 update made A2 cheaper (6x token prices) and shorter (higher stat caps), but A2 still has nothing new to do. Its only new rule, extra stat lines, is passive.

The owner expects A3 to be liked because Reflection is something you *do* with your items (blessings and curses), and it needs crate opening to fuel it. A2 needs its own action like that. The owner's requirements:
- It's a real mechanic, not an event or a rule that just makes things harder.
- It's **kinda required**: it's part of how you get through A2, like tokens are.
- It has **small risk**.
- It doesn't make great items easy to get or go OP over time.
- It still makes sense in later worlds, because each world's mechanic stays for the rest of the game.

## The idea

The worlds become a ladder for your gear:
- **A1:** you take the roll you get.
- **A2:** you **quench** your rolls up toward their max.
- **A3:** you **reflect** past the max, risking curses and shatters.

**Quenching** is "heat the item, plunge it into the ice". You spend **Frost**, a new currency that drops from crates, to raise one stat line's roll quality toward MAXED. Sometimes a quench cracks and the line slips back a little. Nothing is ever destroyed.

## Goals

- From World 2 on, quenching is how your kept gear gets better, and A2 is balanced assuming you do it.
- Getting a line from a bad roll to decent is quick. The last stretch to MAXED is slow and costly, so a MAXED line is still something to be proud of.
- The rare part of an item stays rare: its *combination* of lines (e.g. a sell + luck + damage knife). Quenching never adds lines and never goes past MAXED.

## Non-goals

- No new screens or tabs. Quenching lives on the gear cards and the header, like Reflect.
- No way to turn items into Frost (no salvage).
- No change to Reflection's odds or results. The only addition is that reflecting marks the item as reflected (see "Quench first, then reflect").
- No change to study mode, the leaderboard, or how crates roll items.

## Anti-goals (failure even if it "works")

- A quenched average loadout outperforms a lucky "great" loadout.
- Frost can be farmed. That covers AFK farming (the Lucky Gem, shipped 2026-12-10, pauses crates after 10-20 minutes until a human clicks) and any item-to-Frost loop.
- Players MAX every line by the end of A2.
- Quenching feels mandatory every single minute. It should be a few sessions per rebirth, not constant upkeep.

## Owner decisions

- Quenching is the A2 mechanic. Rejected so far: Frozen Drops, Crate Sets, Frostforge, Case Battles, Ice Grafting, Trade-Ups, Sealed Drops, Rune Sockets, Frost Pacts, Blizzards, Ice or Nothing, the Frozen Vault, weather mutations, the frozen market, moving Reflection to A2, and Frozen Luck. The common reasons:
  - free power ("too op");
  - making great items easier;
  - only happening "every so often";
  - not changing much;
  - not being required.
- ~~It's required: A2 is tuned around quenching.~~ **Changed 2026-12-11: ship it as a boost, not a requirement.** The sim showed A2's pace barely responds to stats: money compounds, so even every carried line MAXED with a big cap raise was only ~1.5x faster, and realistic quenching ~5-10%. Making it required would take a gate (an "exam" to ascend, or locked crates). The owner chose a boost instead.
- **MAXED must stay hard** (owner, 2026-12-11): "quenching shouldn't make it easy to get a maxed line, that would break the game". Most of a line is cheap to fix, but the last stretch to MAXED is expensive and risky, and a typical player ends A2 with 0-1 MAXED lines.
- It has small risk: a crack sets a line back a little and never destroys the item.
- **Frost carries over** through rebirths and ascensions, like Mirror Dust and Shards. Overnight farming is handled by the Lucky Gem, not by a drop budget.
- **Quench first, then reflect.** Once an item has been reflected even once, it can never be quenched again. Frost can't undo Reflection's curses or top up a knocked-back blessed line, so A3 stays as risky as it was tuned.

## How it works

### Frost
- Drops in **World 2 and later** (it stays in A3 alongside Mirror Dust).
- Only from crates that cost money. **The free crate never drops Frost.** Pricier crates drop more (like Mirror Dust: chance per item opened, amount grows with the crate's place in the lineup).
- Shown in the header next to Tokens, Shards and Mirror Dust, from World 2 on.
- Survives rebirths and ascensions.

### Quench
- Works on **locked** Legendary-or-better items, in World 2 or later. *(Builder's call: unlocked gear is wiped on rebirth anyway. Locked gear sells for $0, so quenching can't be turned into money through sell prices, which read q.)*
- You pick **one non-cursed line** that isn't at MAXED yet (q < 1).
- **On success**, the line closes part of the gap to MAXED:
  - The new quality is `q + (1 - q) * step`, with `step` random in a band around a third.
  - `v` is recomputed from the item's own `perkRange` (a knife's main line keeps its 1.5x).
  - A line that ends up within a small distance of 1 snaps to exactly 1 (MAXED), so the climb doesn't go on forever.
- **On a crack**, the line loses a little quality and `v` follows. It never goes below 0 and the item is never destroyed.
  - Crack chance rises with the line's quality: low on bad lines, higher near MAXED.
- **Cost** rises with the line's current quality, so the last stretch is the expensive part.
- **Can't be quenched:**
  - items that have ever been reflected (any result: bless, curse or warded). Reflecting sets `gear.reflected = true`;
  - lines already at or past MAXED (q >= 1, including blessed lines past MAXED);
  - cursed lines (only A3's bless lifts curses);
  - items below Legendary.
- **MAXED lines raise the cap** *(owner decision 2026-12-11, after the sim showed why)*. In World 2+, each MAXED line (q >= 1, not cursed) on *equipped* gear raises that stat's cap a little: Luck and Sell caps by a few %, the Double Shot cap by a couple of points. Damage has no cap, so damage lines don't count. A line blessed past MAXED in A3 counts the same as a MAXED one. Gear is limited to 4 equipped items, so the raise is bounded. Totals still respect the (raised) caps.
  - **Why:** the sim found a typical A2 player already sits near the caps from shards, rebirth upgrades and ordinary gear: Luck about 1.45-1.52 of 1.60, Sell about +57% of +60%, Double Shot 30 of 30. Pushing lines to MAXED then barely helps: A2 went from 2.75 h to 2.65 h even with every locked line MAXED. Raising the cap is what makes quenching matter, and it answers the original complaint that "the item % limit makes everything just take long".
- It asks for confirmation first (like Reflect), showing the cost, the crack chance and the line's current %.

### Where it shows up
- **Gear card:** in World 2 and later, each line that can be quenched gets a small snowflake button next to it. The button is greyed out when you can't afford it, and its tooltip shows the cost and crack chance. The existing card layout and look stay the same.
- **Feedback:** a success flashes light blue, a crack flashes white with a short "cracked" note, and the line's % / MAXED badge updates on the spot.
- **Patch notes:** a new top card explains Frost and quenching.
- **World 2 intro and description:** mention quenching.

## Balance (tuned in tools/sim.js before anything ships)

The levers are:
1. Frost drop chance and amount.
2. The quench step band.
3. How fast cost rises with quality.
4. How fast crack chance rises with quality, and how much a crack costs.
5. World 2 crate difficulty: profit, hpMult or rebirthMult, to make room for quenched gear.

Starting values to sim from:
- The step closes about a third of the gap (random 0.25-0.40).
- Crack chance is 10% at q = 0, rising to about 30% near MAXED. A crack takes off 0.05-0.10 q.
- The cost roughly quadruples from a fresh line to a near-MAXED one.
- About 15-25 quenches over a full A2 playthrough.

The sim must model quenching: the bot earns Frost from the crates it opens and spends it on its carried (locked) loadout, best-value line first (sell > luck > Double Shot > damage).

How the checks use it *(builder's calls)*:
- **World 2's existing checks run with quenching**, because A2 is balanced around it: first run, later rebirths, great vs empty, empty vs typical, and the W1/W2/W3 length ratios. A separate no-quench run of the typical loadout gives the "boost" check (below).
- **World 3 starts from quenched gear.** Real A3 players arrive with A2-quenched locked gear and leftover Frost, and they keep quenching in A3. So World 3's typical loadout starts at the sim's end-of-A2 quenched state. World 3 may be retuned (rebirthMult, Frost rate) to stay at 45-60 min later rebirths.
- **"Doesn't beat great"** compares the typical loadout *with* quenching against the great loadout *without* quenching, both in World 2. Working your average gear can catch up, but it shouldn't beat a lucky player who never bothered.
- **Mirror Dust farming:** the existing "junk farming loses dust" check must still pass with quench-then-reflect included (quenched items refund more dust when they shatter).

New `--check` targets (all existing targets must still pass):

| Check | Target |
|---|---|
| World 2 later rebirths, quenching (hard, typical) | 25-40 min (the current band) |
| World 2, never quenching | 0.97-1.20x the quenching time: a small boost, never a wall and never OP (measured within noise: typical players sit near the caps and MAXED is hard) |
| Quenched typical loadout | does not beat the "great" loadout (never quenched) |
| End of World 2, typical player | median 0-1 lines at MAXED (MAXED is hard) |
| Free crate | drops 0 Frost |
| World 3 | keeps its tested pace (later rebirths 45-60 min). Frost carried into A3 must not break it. |

## Saves and old data

- `state.frost` defaults to 0 and is kept in `foreverFields()` and saves.
- Old saves load with 0 Frost.
- Old saves: an item with stars, or with a cursed line, counts as reflected, so it gets `reflected = true` on load.
- Line quality `q` is already saved per perk. Quench only changes `q` and `v`, so there are no new item fields.

## Tests (node:test, against the real game)

- Frost never drops in World 1 or from the free crate; it drops from paid crates in World 2+ and more from pricier ones.
- Frost survives rebirth and ascension.
- A quench spends Frost, raises q toward 1, and recomputes v from perkRange (including a knife's 1.5x main line).
- A line near 1 snaps to exactly 1, and a MAXED line can't be quenched.
- Cursed lines, lines past MAXED (blessed), items below Legendary, unlocked items, and World 1 can't be quenched.
- After any reflection (bless, curse or warded) the item can't be quenched. Old-save items with stars or cursed lines load as reflected.
- A crack lowers q a little, never below 0, and never removes the item or a line.
- Cost and crack chance rise with q.
- Can't quench without enough Frost.
- Stat totals respect the raised caps after heavy quenching. The raise counts only MAXED, uncursed, equipped lines of luck, sell and Double Shot, only in World 2+. World 1 caps never move.
- The gear card shows the snowflake only in World 2+ and only on lines that can be quenched.

## Left to the builder

- Exact names and copy, within the owner's vocabulary ("Frost", "Quench").
- Exact numbers: drop rate, step band, cost curve, crack curve, snap distance and World 2 retune, all within the targets above.
- Exact button styling, within the existing gear-card look.

## Anti-cheat note

Anti-cheat and the Supabase backend are Joseph's. Saves are stored as JSON with no per-field checks. `state.frost` is a new field, so tell Joseph about it in case his checks look at save fields.

## Final numbers (tuned 2026-12-11)

- **Frost:** 2% chance per item opened from a paid crate in World 2+. The amount is 1 + the crate's rung + 0-2.
- **Quench:** costs 10 Frost x (1 + 6q), so the last stretch costs 7x. It closes 25-40% of the gap to MAXED and snaps to MAXED within 1.5%. Crack chance is 10% at 0%, rising to 40% at MAXED, and a crack costs 0.05-0.10 q.
  - From 33%, reaching 90% takes about 11 quenches. MAXED takes about 70 quenches and about 4,000 Frost (pure math, 4,000 trials).
- **Cap raise per MAXED equipped line:** Luck +0.05, Sell +0.05, Double Shot +2.
- **Sim, typical hard player in A2:**
  - about 15-17 quenches and 0 MAXED lines;
  - end line quality 0.44, so the World 3 baseline uses `A2_END_Q = 0.44`;
  - total 2.74 h with quenching against 2.80 h without, a boost within noise;
  - later rebirths 29-33 min.
- **World 3:** later rebirths 52-58 min, unchanged.
- **The "World 3 great vs empty 2-3x" check** sometimes reads 1.8-2.0. That's pre-existing: the build before quenching gives 1.94.
