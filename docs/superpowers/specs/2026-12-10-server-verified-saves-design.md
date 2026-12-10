# Server-Verified Saves (anti-cheat) - Design

Status: draft for the owner and Joseph to review. Nothing is built yet.

## Why

About 40 people play now, far more than the ~5 friends it was made for. People still cheat:
- Some players reach 999 ascensions even after save-code import was removed.
- The game runs entirely in the player's browser. The browser decides damage, loot, credits and rebirths.
- The server stores whatever the browser sends. Anyone can open DevTools (F12) and type `state.ascensions = 999`.
- Anyone can also write their own leaderboard row straight to Supabase with the public key.

Caps and speed limits on the leaderboard only make the lies smaller. The owner wants the real fix: **the server decides what a signed-in player's save is.**

## Goals

- Signed-in progress (the cloud save and the leaderboard) can only change by playing by the game's rules, at a humanly possible speed.
- Editing `state` in DevTools, or sending made-up data to Supabase, changes nothing that sticks. The next sync puts the real save back.
- Loot can't be forged. Rolls come from randomness the server controls.
- The game feels exactly the same: no waiting on the internet when you click or open a crate.
- One copy of the game rules. The server runs the same code as the game (`index.html`), not a rewrite.

## Non-goals

- Stopping autoclickers and macros. A script can still click for you, but never faster than the click-speed limit below.
- Verifying the **offline download** or **guest play**. They keep working as now, saved in the browser, and never count on the leaderboard.
- Checking study answers. Study mode stays as it is; skipping questions doesn't speed up progress much.
- Hiding or scrambling the game code. That's pointless once the server decides.

## Anti-goals (would make this a failure even if it "works")

- Honest players losing progress. Only a rejected or cheated stretch gets undone, and an honest player should almost never see one.
- Lag on clicks or crate opens.
- Two copies of the game rules that drift apart.
- Going past Supabase's free plan at today's player count.

## Approaches considered

1. **Server runs every action.** Each crate open is a request, and the server rolls the loot. Most secure, but:
   - the game rules would have to be rewritten for the server;
   - every crate open waits on the network;
   - about 40 players opening a crate every few seconds would pass the free plan's limit of 500,000 Edge Function calls a month.
2. **Server replays the player's actions (chosen by the owner).** The browser plays normally and keeps a log of what the player did. Every ~30 seconds it sends the log. A Supabase Edge Function replays it with the same game code and saves the result.
   - About as secure as 1 in practice.
   - Reuses the existing code, and nothing feels different to players.
   - About one call per player every 30 seconds.
3. **Database limits only** (ascension cap and speed limit on the leaderboard). This was ruled out as a bandaid: cheaters could still fake any progress that stays under the limits.

## How it works

### The loop
1. The player signs in. The game loads their save from the server, along with a **random seed** and a **sync number**.
2. The player plays. Every state-changing action goes in a short log with a timestamp: break crate, sell, equip, buy, rebirth, reflect, miner key, and so on. Results show instantly, worked out locally with the seed.
3. Every ~30 seconds, and when the tab is hidden, the game sends `{ syncNumber, log }` to the Edge Function `vb-sync`.
4. The Edge Function loads the saved state and runs `replay(state, log, seed, timeBudget)`, which is game code. It stores the result, a new seed and syncNumber + 1, and updates the leaderboard.
5. The server answers with the result. If the browser's version matches, nothing visible happens. If not, the browser replaces its state with the server's (see "When they disagree").

### What the server checks during replay
- **Every action follows the game's own rules.** For example, a rebirth requires enough credits, and nobody can equip an item they don't own. The replay calls the real game functions, which already refuse illegal moves. A refused action marks the batch as invalid from that point on.
- **The log fits inside real time.** The server notes its own clock at every accepted sync. The log's timestamps must be in order and span no more than the server time since the last sync.
  - There's no cap on saved-up time. A player whose wifi drops for two hours can still sync two hours of play.
  - Made-up play still has to follow every rule at a human click speed, so idling first gains a cheater nothing.
  - The game has no passive income. Tokens come only from the miner, which is limited by its own key speed.
- **Click speed.** Breaking a crate needs `ceil(HP / clickPower)` clicks. The total clicks in a batch must fit in its time span at **20 clicks per second at most**, plus each crate's minimum open time.
- **Miner speed.** At most 15 correct keys per second, and each key must land before that word's drain timer would have run out.
- **Loot.** Every loot roll uses the seeded generator. A forged item or a lucky reroll can't happen, because the server rolls the same numbers itself.
- **Nothing is copied from the browser's state.** Every change, settings included, arrives as an action the replay applies. That covers:
  - choosing a crate, the open amount, auto-sell choices and the study toggle;
  - study decks, which have a size limit.

  The server never takes a field from the browser's save as-is, so there's no back door around the rules.

### When they disagree
- If the sync number doesn't match, for example with two tabs open or after a moderator edit, the whole batch is rejected and the browser reloads the server's save.
- Otherwise, the server replays the batch up to the first invalid action and keeps the valid part. It drops the rest.
- It saves a flag for moderators: who, when, which action, and why.
- The browser gets the server's state and switches to it. For an honest player, this only happens if something odd occurs, like two tabs open at once. They lose at most the last ~30 seconds.
- Small number differences between browsers are possible, because Firefox and Safari do some maths slightly differently from Chrome and the server. The server's answer always wins, so such differences quietly fix themselves. We record how often a mismatch happens, to catch real bugs.

### Randomness
- Gameplay randomness moves to a seeded generator `rng()`, for example sfc32, saved in the game state. That covers loot, rarity, perk rolls, extra lines, double shot, dust, wards and reflection results: about 17 spots in `index.html`.
- Visual randomness (particles, stars, shuffles of study questions) stays `Math.random()`, so effects can't throw the replay out of step.
- The server picks a **new seed at every accepted sync**.
  - The browser has to know the current seed to show loot instantly. In theory a very determined cheater could predict the next ~30 seconds of rolls.
  - With a fresh seed every sync, that window is tiny, and the most it buys is picking which crate to open next.

### Where the code lives
- **`index.html` (the game)** gets:
  - `rng()` and the seed;
  - an `actionLog` recorded at each state-changing entry point;
  - `replay(state, log, seed, budget)` for the Edge Function and the tests to use;
  - a new sync that talks to `vb-sync` instead of writing `vb_saves` directly.

  The offline download stays one file and keeps working, because it never syncs.
- **`supabase/functions/vb-sync/index.ts` (Edge Function)** does four things:
  1. Checks the player's login.
  2. Loads the game script for the same version as the client. It fetches `index.html` from vault.reillyl.com once per warm instance and runs it with a stubbed page, the same way `tools/load-game.js` already does for the tests.
  3. Runs `replay`.
  4. Writes the save, the leaderboard row and any flag with the service role.

  It rejects clients on an old version with "please refresh".
  - **Version rule:** each release that changes any game rule must bump `VERSION`. Otherwise the server would replay with different rules than the player's browser used.
  - **Which game code the server uses:** it keeps one warm copy per `VERSION`. If the client's version is newer than what the site serves (GitHub Pages is still deploying), the browser keeps the log and retries in a minute. If the client's version is older, it gets "please refresh".
  - **Long logs:** after a long time offline, the browser sends the log in chunks of at most about 2,000 actions per call, so no single call runs too long.
  - **The leaderboard name** comes from the Google account on the server, the same way `vb_admin` does it, not from the browser.
- **`supabase/serverside.sql`** does three things:
  1. Removes players' insert and update rights on `vb_saves` and `vb_leaderboard`. Players can still read their own save, and everyone can read the board.
  2. Adds the server-only columns: seed, sync number, last sync time, time bank, version.
  3. Adds a `vb_flags` table that only moderators can see.

  Joseph's `vb_admin` moderator function keeps working, because it runs with database owner rights. A moderator edit also bumps the sync number, so the game reloads the edited save.

### Cutover (one update day)
1. Joseph checks the top of the leaderboard in the Mod tab and resets or deletes known cheaters.
2. The SQL resets saves with impossible values (more than 3 ascensions or 5 rebirths) to 0, keeping their gear.
3. Joseph runs the SQL and deploys `vb-sync` from the Supabase dashboard (no command-line tools needed).
4. Push the new `index.html`. Anyone with an old tab open gets "please refresh" on their next save.

## Cost at today's size

- **Calls:** 40 players × ~1.5 hours a day × 120 syncs an hour is about 7,200 calls a day, or about 220,000 a month. The free plan allows 500,000 a month.
  - At about 90+ active players we'd change syncing to every 60 seconds, or move to Pro.
  - The game only syncs when the log isn't empty, so idle tabs cost nothing.
- **Work per call:** replaying 30 seconds of play is tiny. The real risk is the time to start the game script on a cold instance, measured against Supabase's per-request CPU limit. Their docs say 2 seconds, while one help page mentions 200 ms, so the spike measures it.

## The parts this depends on (check first)

A **spike** (a quick throwaway test, about half a day) before anything else:
1. In Joseph's project, deploy a test Edge Function that fetches `index.html`, starts the game script with a stubbed page, and replays a recorded sample log.
2. Measure the cold and warm CPU time against the limit.
3. Confirm the hosted runtime allows running fetched code. Supabase's own blog has an example that does this.

**Go:** build as designed. **No-go:** fall back to bundling a copy of the game script inside the function at deploy time, still one source but copied on each release. If that also fails, fall back to approach 3 as a stopgap.

## Build phases

1. **Spike:** the go/no-go above.
2. **Deterministic game.**
   - Add `rng()`, the action log and `replay()`.
   - Tests: play a session through the real functions while recording, replay the log on a fresh copy of the save, and check the result is identical.
   - Tests for the speed limits and for forged logs (fake items, out-of-order times, too many clicks).
   - Balance sim unchanged; it should give the same results.
3. **Server.** The SQL and `vb-sync`, with a SQL test file in the same style as `supabase/tests/moderation.sql`.
4. **Client sync.** Replace direct save and leaderboard writes with `vb-sync`, handle the server's answer, and add the version gate.
5. **Cutover day.** As above.

Rough size: a few days of work, mostly phase 2.

## Decisions made in this doc (owner and Joseph can change them)

- **Click limit:** 20 clicks a second. Autoclickers are allowed up to that speed and gain nothing above it.
- **Miner limit:** 15 keys a second.
- **Sync every 30 seconds.**
- **At cutover,** cloud saves are trusted as they are, except impossible values (more than 3 ascensions or 5 rebirths), which reset to 0 with gear kept. Joseph reviews the top of the board by hand.
- **Guest and offline play** stay unranked and unchecked.
- **Moderator flags** go to a `vb_flags` table, read in the SQL editor at first. Adding them to the Mod tab can come later.

## Left to the builder

- Exact log format and action names.
- Which seeded generator to use.
- How to store the time bank.
- The exact text of the "please refresh" and "progress restored" messages. Keep them short and calm.
