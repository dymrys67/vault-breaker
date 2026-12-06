# Balance sim results

Produced by `node tools/sim.js`, which plays the real game code from index.html with a bot.

**Bot assumptions:**
- Players:
  - hard: 8 clicks/s, 3 s per break.
  - normal: 6 clicks/s, 7 s per break, which covers the study question and spinner.
- The Miner adds about 12 tokens/min.
- The bot keeps 3 batches of bankroll and locks its best items at each rebirth.
- It uses the game's own `doRebirth`.

**Loadouts:**
- empty: nothing locked.
- typical: 4 locked items with average rolls from the previous world.
- great: 4 locked 3-line items at q 0.8.

## Baseline v0.067 (before the Worlds update)

World 1, played at A1 with the World 1 shard upgrades (edge 2, fate 1, golden 1, core).

| Scenario | First run | Later rebirths | Whole ascension | Easy share |
|---|---|---|---|---|
| hard, empty | 0.6 h | 0.38 h | 2.21 h | 0 |
| hard, great | 0.02 h | 0.07 h | **0.28 h** | 0.08 |
| normal, empty | 1.34 h | 0.89 h | 4.64 h | 0 |
| normal, great | 0.04 h | 0.12 h | 0.53 h | 0 |
| fresh A0 player, normal | 6.45 h | - | - | - |
| fresh A0 player, hard | 3.06 h | - | - | - |

**Great build vs empty build:** about 8x faster for both players (2.21 / 0.28 hard, 4.64 / 0.53 normal). The design target is 2-3x.

The single-line World 1 rolls produce no sell + luck + damage knives at all (p3stat = 0).

## Task 3: multi-stat rolls (World 2 knives, `node tools/sim.js --rarity --world 2`)

Settings:
- `LINE_ODDS` = [0.85, 0.14, 0.01]
- `KNIFE_LINE_ODDS` = [0.899, 0.10, 0.001]
- `EXTRA_STAT_WEIGHT` = { dmg 8, dshot 4, luck 1, sell 0.3 }
- Quality q = r^2, and the top 0.5% of rolls snap to MAXED.

| Knife | Odds |
|---|---|
| Sell + luck + damage (`p3stat` 0.0035) | about 1 in 285 (target 1 in 200 to 1 in 400) |
| Same, with every line at q >= 0.7 (`p3statGood` 0.00001) | about 1 in 100,000 (target 1 in 10,000 or rarer) |
| 4 lines, every stat | about 1 in 1000 |

## Task 4: economy soft caps (World 1, played at A1)

Settings:
- `CRATE_PROFIT` stays at 1.18.
- `SELL_CAP` 0.35 and `LUCK_CAP` 0.35. Each is a soft cap: effective = cap * (1 - e^(-raw/cap)).
- `DSHOT_CAP` goes from 75 to 25.

| Scenario | First run | Later rebirths | Whole ascension | Easy share |
|---|---|---|---|---|
| hard, empty | 0.84 h | 1.22 h | 5.21 h | 0 |
| hard, great (World 1 lines, q 0.8) | 0.22 h | 0.47 h | 2.02 h | 0.01 |
| fresh A0 player, normal | 6.32 h | - | - | - |

**Great build vs empty build:** 2.6x (target 2-3x). In v0.067 it was 8x.

**Fresh player:** 6.32 h, against 6.45 h for v0.067 under the same bot.

Settings tried along the way (whole ascension for empty / great):

| Profit, sell cap, luck cap, Double Shot cap | Empty / great | Ratio |
|---|---|---|
| 1.18, 1.5, 1.5, 75 | 3.44 / 0.67 h | 5.1x |
| 1.05, 1.0, 1.0, 75 | 5.19 / 0.87 h | 6.0x |
| 1.18, 0.4, 0.4, 30 | 5.25 / 1.69 h | 3.1x |
| 1.12, 0.5, 0.5, 25 | 4.93 / 1.66 h | 3.0x |

With profit 1.15 instead of 1.18, a fresh player's first run was 8.3 h. That was too slow.

## Task 8: Worlds (pre-reflection)

**Sim changes:**
- Shard upgrades now match what a player can afford on arrival. Ascensions pay 10, 15 and 20 shards, so the budget is 10 at A1, 25 at A2 and 45 at A3:
  - World 1: edge 1, golden 1.
  - World 2: edge 2, fate 1, golden 1, echo 1.
  - World 3: edge 2, fate 2, golden 2, echo 1, drill 1.
- Before this, the sim gave every player Eternal Core plus about 46 shards of upgrades in World 2.
- Shop upgrades reset on ascend unless the player owns Eternal Core. That case is reported as an INFO row.

**Game settings:**
- Each world has its own difficulty in `WORLDS`:

  | World | Crate HP | Payback | Token upgrade prices |
  |---|---|---|---|
  | 1 | x1 | 1.20 | x1 |
  | 2 | x3 | 1.10 | x12 |
  | 3 | x7 | 1.065 | x25 |

- Shop upgrade prices and Head Start money scale with the world's 1000x money.
- `CRATE_PROFIT` (World 1 payback) goes from 1.18 to 1.20.
  - Re-measured over 60 runs, v0.067 takes 6.05 h for a fresh study-mode player.
  - At 1.18, the new rolls and caps made that 7.2 h (+19%). At 1.20 it is 6.3 h.
- `SELL_CAP` and `LUCK_CAP` go from 0.35 to 0.45.
  - At 0.35, one average carried item already filled both caps.
  - That left a "great" build no better than a typical one, about 1.8x faster than an empty build in World 3.

**First-run target.** The 3-4 h first-run target was dropped. Every rebirth climbs the same crate ladder from zero, and the first run in a world has the lowest rebirth cost. So a first run can't be 3-4x longer than a later one without making later runs much longer too. It is now in the same band as later rebirths, and each world's total time grows instead.

`node tools/sim.js --check`:

```
PASS  World 1 fresh first run within 15% of v0.067 (normal): 6.3
      world 1 hard: typical {"world":1,"player":"hard","loadout":"typical","firstRunH":1.77,"laterRebirthH":0.53,"totalH":3.77,"easyShare":0,"hitLimit":0}
      world 1 hard: empty total 4.01h, great total 1.8h
PASS  World 1 easy stretch <= 20%: 0
PASS  World 1 great vs empty build 2-3x: 2.23
      world 2 hard: typical {"world":2,"player":"hard","loadout":"typical","firstRunH":0.68,"laterRebirthH":0.77,"totalH":3.76,"easyShare":0.1,"hitLimit":0}
      world 2 hard: empty total 8.52h, great total 3.51h
PASS  World 2 easy stretch <= 20%: 0.1
PASS  World 2 great vs empty build 2-3x: 2.43
PASS  World 2 first run 35-75m (hard, typical): 0.68
PASS  World 2 later rebirths 45-60m: 0.77
PASS  World 2 empty <= 3x typical: 2.27
      world 3 hard: typical {"world":3,"player":"hard","loadout":"typical","firstRunH":0.8,"laterRebirthH":0.91,"totalH":4.5,"easyShare":0.07,"hitLimit":0}
      world 3 hard: empty total 9.96h, great total 4.41h
PASS  World 3 easy stretch <= 20%: 0.07
PASS  World 3 great vs empty build 2-3x: 2.26
PASS  World 3 first run 35-75m (hard, typical): 0.8
PASS  World 3 later rebirths 45-60m: 0.91
PASS  World 3 empty <= 3x typical: 2.21
PASS  World 3 at least 15% longer than World 2: [3.76,4.5]
INFO  World 2 with Eternal Core: first 0.22h, later 0.76h, total 3.36h
PASS  sell+luck+dmg knife ~1 in 300: 0.0034225
PASS  good god knife <= 1 in 10,000: 0.0000125
SKIP  reflection targets (reflections not built yet)

All targets met
```

Study mode on (normal player), typical carry:

| World | First run | Later rebirths | Whole world |
|---|---|---|---|
| 1 (A1) | 3.69 h | 1.1 h | 7.99 h |
| 2 | 1.23 h | 1.35 h | 6.46 h |
| 3 | 1.49 h | 1.67 h | 8.23 h |

## Task 9: reflections (`node tools/sim.js --reflect`)

**Settings:**
- `REFLECT_COST` is 20 Mirror Dust.
- `REFUND_RATE` is 0.25. Refunds are weighted by line: sell 4, luck 3, Double Shot 2, damage 1. Each line counts by its roll quality, times a rarity factor (0.5 for Legendary up to 2.5 for Ascended), times 1 + 0.15 per star.
- `DUST_DROP_CHANCE` is 0.006 per item opened in World 3+. Each drop gives 1 + the crate's rung + 0-2 dust.
- `WARD_DROP_CHANCE` is 0.00015.
- The odds use the spec's starting table, with straight lines between the rows: bless/curse/shatter is 80/18/2 at 0 stars, 45/40/15 at 5 stars and 25/45/30 at 9 stars.

| Measure | Result |
|---|---|
| Junk farming (reflect an average Legendary once) | -19.9 dust per try. Only a shatter refunds anything, and junk gets back 3 of 20. |
| Reflect one item until 5 stars or a shatter | reaches 5 stars 58% of the time |
| Dust from one World 3 playthrough (hard, typical, R0 to R5) | 250-445, which pays for 12-22 reflections |
| Wards from one World 3 playthrough | 0-2 |

## Final review fix: realistic World 1 carry

Locked gear now survives ascending, so an A1 player carries the gear they locked at A0. The sim's World 1 "typical" loadout now holds 1-line items at q 0.33. Before this fix it was empty.

`--check` gained a new row: World 2 must take at least 10% longer than World 1.

Whole-world time (hard player, typical carry):

| World | Whole-world time |
|---|---|
| 1 (A1) | 1.84 h |
| 2 | 3.72 h |
| 3 | 4.52 h |

All targets are met.
