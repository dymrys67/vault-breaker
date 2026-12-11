# A2 less of a grind (short design)

**Why:** Players near the top (the owner is at A2 R2) say A2 is boring next to A0/A1. It's the same loop with bigger numbers. Tokens are much harder to get, and the stat caps mean A1 gear is already near max, so better A2 drops don't feel better. It also takes long, with nothing new until A3's Reflection.

**Decided (owner):**
- Cheaper tokens in World 2: token upgrades cost 6x World 1 (was 12x). World 3 stays 25x.
- Higher stat caps from World 2 on: Luck and Sell max +60% (was +45%), Double Shot max 30% (was 25%). The caps never go back down, so World 3 has the same caps.
- World 2 gets shorter, not rebalanced back to the old length (owner went with this pick).

**Not in this change:** a new thing to do in A2. Rejected so far:
- Frozen Drops: it didn't feel right, wouldn't make sense once you're in A3, and the reward was vague.
- Crate Sets and Frostforge: too OP. A2's new thing must not hand out free power.
- Case Battles: the owner has been avoiding adding them.

**Approaches considered for the pacing:**
1. Keep World 2 shorter and hold World 3 at its tested pace. **Picked.**
2. Make World 2 crates tougher to keep its old 45-60 min length. Rejected: the complaint is the length.
3. Let both worlds speed up. Rejected: World 3 wasn't part of the complaint.

**How World 3 keeps its pace:** the higher caps sped World 3 up (later rebirths 53 to 41 min). Trimming its crate payout or adding crate HP barely moved it. A per-world rebirth cost multiplier did: World 3 rebirths cost 4x (`rebirthMult` in WORLDS).

**Sim (3 runs each):**

| | World 2 later rebirths | World 2 total | World 3 later rebirths | World 3 total |
|---|---|---|---|---|
| Before | 46-49 min | ~3.9 h | 51-55 min | ~4.5 h |
| After | 34-38 min | ~2.7-2.9 h | ~55 min | ~4.5 h |

The `--check` band for World 2 is now 25-40 min for later rebirths and 25-60 min for the first run. World 3 keeps 45-60 and 35-75.

On their own, each change brings World 2 later rebirths to about 38 min.
