# Ore Merge (replaces the Miner) - Design

Status: draft for the owner to approve.

## Why

Tokens buy Parallel Processing (open more crates per break) and Overclocking (faster spins). Parallel Processing is what gets a player out of the early game. Rebirth wipes tokens and shop upgrades unless the player owns the Memory perk, so tokens are needed again every run.

The Miner is the only way to get tokens, and players hate it:
- "Everyone hates miner. Kill it." (Rowan)
- Most of its pay comes from a combo, and one slip resets the whole combo.
- It's a reflex game, and many Chromebooks have bad input lag.
- It isn't fun, and people don't want to be stuck on it all the time.

As a result, new players get stuck early. The balance sim also assumed everyone mined on the side (about 12 tokens a minute), so real players have been slower than the tested numbers.

## Goals

- A token side game that is actually fun, built in the style of 2048, with our own theme and art.
- **Nothing to lose.** Every token is banked the moment it's earned. A full board just starts a new board.
- **Lag-proof.** It's turn-based, so input lag can't cost anything.
- **Pays better than the Miner** per minute, so less time is spent on it. A short session each run is enough.
- Works with the keyboard; no touchpad aiming needed.

## Non-goals / anti-goals

- No combo or streak that resets.
- No timers, reflexes or drag gestures.
- It must not become the best way to make *credits*. It only gives tokens.
- It shouldn't be farmable by mashing keys at random. Random play must earn clearly less than thoughtful play.

## Decisions made with the owner

- **The Miner is removed completely.** Ore Merge replaces it in the same tab slot.
- **Ore Merge was picked** over a typing test (owner worried about combo-style pressure), a reel or reflex game (Chromebook lag), drones, contracts, a salvage forge, and passive income.

## How it plays

- **The board:** a 4x4 grid. Arrow keys or WASD slide every ore one way, and two of the same ore merge into the next tier. There are also big on-screen arrow buttons for anyone without a keyboard.
- **New ores:** after each move, a new low-tier ore appears in an empty cell.
- **Pay:** every merge pays tokens instantly, by the tier it creates. Higher tiers pay much more, so building big ores beats random sliding.
- **A full board** with no moves left shows "Board full - +X tokens this board" and a **New Board** button. Nothing is lost.
- **The board is saved,** so leaving the tab, rebirthing or reloading keeps it. Rebirth and ascend do not clear it. It's a side game, not progress.
- **Ore tiers,** about 11, each with its own gem art (SVG, in the game's style): Coal, Copper, Iron, Silver, Gold, Jade, Amethyst, Ruby, Sapphire, Diamond, Void Crystal.
- **Small touches:**
  - a soft pop on each merge;
  - a floating "+N" on the merged tile;
  - "Best ore" and "tokens this board" counters.

```
 ORE MERGE                         +212 tokens this board
 [Coal ][Iron ][     ][Coal ]      Best ore: Diamond
 [Gold ][Iron ][Coal ][     ]
 [     ][Gold ][     ][     ]          [ ^ ]
 [Dia  ][     ][     ][Iron ]     [ < ][ v ][ > ]
```

## Pay and balance

- **Tuned numbers (from the sim):** making a tier-2 ore pays 0.035 tokens. Each tier up pays 5x more until Ruby (tier 8: about 550 tokens), then only 2x more per tier (Void Crystal: about 4,400). The steep part makes mashing lose. The soft top stops 2048 experts from maxing every token upgrade with one board, since past Ruby a bigger ore pays the same per move. Moves less than 250 ms apart are ignored (at most 4 moves a second).
- **What "better than the Miner" means:** the Miner's combo had no cap and each key paid 0.5 + 0.05 x combo, so long combos paid hugely (a run of N keys pays 0.5N + 0.025N^2). Players usually built combos of 200-300 before slipping (from the owner). At 1.5 keys a second that is about 490-715 tokens a minute; a combo-500 run at 2 keys a second is about 1,550.
- **Sim results (World 1, no upgrades, tokens per minute):** casual player about 750-860, expert (thinks two moves ahead) about 2,800-3,000, random mashing about 340-360. Casual play beats a combo-250 Miner run (about 600).
- **Same tokens, less time:** the balance was tuned on the Miner's token supply. Because Ore Merge pays more per minute, the sim's player now takes a quick 15-second merge every 10 minutes of crates (the board carries over between breaks). That gives World 2/3 rebirth times matching the Miner version (World 2 later rebirths 46-49 min vs 47; World 3 51-55 vs 55). Someone who merges for a full minute every 10 minutes moves faster (World 2 later rebirths about 34 min), as heavy combo grinders did with the Miner.
- **Pay is the same in every world** (changed during the build). The first plan was to multiply pay by each world's `tokenCost` (1x, 12x, 25x). The sim showed that made World 2 and 3 rebirths about 40% faster, because their balance counts on token upgrades being scarce there, as they were with the Miner. With flat pay, World 2/3 stay where they were tested.
- **Target:** about **1 minute of Ore Merge per 10 minutes of crate play** gives the tokens the balance sim assumed. So roughly 5 minutes of merging per ~50-minute run.
  - Tune with a bot in the sim that plays merge with a simple strategy at a realistic move speed of about 3 moves a second.
  - Also check that random mashing earns well under half as much per minute.
- **Better than the Miner:** a bot for each at the same effort must show Ore Merge paying more tokens per minute.
- **Sim change:** the balance sim now models a player who stops opening crates to merge for a while each run, instead of free tokens on the side. All existing `--check` targets must still pass.
- **Upgrades carry over by ID, so saves keep their levels:**

  | Upgrade | Was | Becomes |
  |---|---|---|
  | Rebirth perk `miner` | "Miner Overclock +20%" | "Ore Yield: +20% tokens from Ore Merge" |
  | Shard upgrade `drill` | Miner bonus | "Deep Drill: +25% tokens from Ore Merge" |

- **Key-spam guard:** a short slide animation (~100 ms) during which input is ignored. That caps it at about 10 moves a second.

## Removing the Miner

- Remove the Miner tab, its UI, its keyboard handler and its constants. Ore Merge takes the tab.
- Old saves:
  - `stats.bestCombo` is dropped or ignored;
  - `perms.miner` and `shardPerms.drill` keep their levels and now boost Ore Merge;
  - the board starts empty.
- Patch notes: "The Miner is gone. Meet Ore Merge: slide and merge ores for tokens. You keep every token you earn, and it pays better."

## Tests

- **Core moves:** a slide merges correctly; one move never merges the same tile twice; and a new ore appears only after a move that changed the board.
- **Board full:** no moves left means board-full is detected, and New Board resets the board but not your tokens.
- **Pay:** pays by tier (steep to Ruby, 2x per tier after) and scales with upgrades; the same in every world.
- **Saving:** the board survives a save and load and a rebirth.
- **Miner removal:** the Miner is gone and old saves with miner fields still load.
- **Sim:** `--check` still passes, plus the new merge pay checks (casual beats a combo-250 Miner run by 20%+; mashing earns under half of casual play; an expert earns under 5x casual).

## Left to the builder

- The exact tokens per tier (from the sim).
- The tier art details.
- Animation timing.
- Whether a new ore is sometimes tier 2 (like 2048's "4").
