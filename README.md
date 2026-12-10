# Vault Breaker Reformed

A crate-opening study game. Answer a question to open each crate.
Live at **https://vault.reillyl.com** (GitHub Pages).

- `index.html` - the whole game (one file). The same file also works as an offline download.
- `vendor/supabase.min.js` - local copy of supabase-js 2.117.3, so school filters that block CDNs can't break sign-in.
- `supabase/setup.sql` - database setup for accounts + cloud saves.
- `CNAME` - tells GitHub Pages to serve this at vault.reillyl.com.

## Supabase setup (one time)

1. **Database:** Supabase dashboard -> SQL Editor -> New query -> paste all of `supabase/setup.sql` -> Run.
   It only creates one table, `vb_saves`, with row-level security so each player can only read/write their own save.
2. **Google sign-in:** Authentication -> Sign In / Providers -> Google -> enable it and add a Google OAuth
   client ID + secret (Google Cloud Console -> APIs & Services -> Credentials -> OAuth client, type "Web application").
   In Google Cloud, add the **Callback URL** shown on Supabase's Google provider page
   (`https://<project-ref>.supabase.co/auth/v1/callback`) to the client's *Authorized redirect URIs*.
   If Google sign-in is already set up in this project for something else, just reuse it.
3. **Allowed redirect:** Authentication -> URL Configuration -> add `https://vault.reillyl.com` to **Redirect URLs**.
4. **Keys into the game:** Project Settings -> API (or Data API / API Keys). Copy the **Project URL** and the
   **publishable / anon** key (NOT the secret / service_role key) into these two lines near the bottom of `index.html`:

   ```js
   const SUPABASE_URL = '';
   const SUPABASE_KEY = '';
   ```

   Commit and push. GitHub Pages updates in about a minute.
5. **Leaderboard:** SQL Editor -> New query -> paste all of `supabase/leaderboard.sql` -> Run.
   Creates `vb_leaderboard` (anyone can read it, players only write their own row). The database stamps
   when each player reached their A#R#, which is the tiebreak, so it can't be faked.
   To remove a cheater: `delete from public.vb_leaderboard where name = 'TheirName';`

Both values are safe to be public: the table rules only let a signed-in player touch their own row.
While they're empty, the site still works but just plays offline (no sign-in screen).

## How saves work

- Signed in: the save lives in `vb_saves` and follows the player to any computer (synced every ~20s and when the tab is hidden).
- Signed-in sessions always load their own cloud save. New accounts start fresh; guest progress is never uploaded into an account. Browser storage holds only separate guest progress.
- Switching Google/Chrome accounts alone does not switch the game login. Sign out in the game, sign in again, and pick the intended Google account. The header shows the player name.

## Development (tests and balance sim)

No build step. Everything runs on plain Node (v20+), with no installs.

- `node --test tests/*.test.js` runs the unit tests. They load the real game script from `index.html` with a stubbed page, then check:
  - rolls, the economy and the save migration;
  - locked gear, worlds and reflections.
- `node tools/sim.js --check` runs the balance simulator. A bot plays the real game code through every world and checks the design targets:
  - run lengths;
  - how short the easy stretch is;
  - great vs empty gear;
  - how rare god rolls are;
  - that reflecting junk loses dust.

  Other modes are `--world 2 --player hard --loadout typical`, `--fresh`, `--rarity` and `--reflect`. The results are in `docs/superpowers/sim-results.md`.
- `node tools/check-ascii.js index.html` checks that the game file stays plain ASCII. Use HTML entities like `&#9733;` for symbols.
- Each world's difficulty lives in `WORLDS` in `index.html`: `scale`, `hpMult`, `profit` and `tokenCost`. Re-run the sim after changing any of them.
- The offline download is a byte-for-byte copy of `index.html`.

## Moderator menu (SQL Editor only)

1. Open `supabase/moderation.sql`, copy the ENTIRE file, paste it in Supabase SQL
   Editor, and Run. Run `setup.sql` and `leaderboard.sql` first if those tables are not installed.
2. Find your User UID in Authentication -> Users, then run this separately:
   `insert into public.vb_moderators (user_id) values ('YOUR-USER-UUID') on conflict do nothing;`
3. Publish the updated index.html to GitHub Pages. Sign out, sign back in, open the Mod tab.
   Only approved accounts see Mod; Cfg stays empty. No TypeScript, CLI, or Edge Function is needed.
4. Revoke access in SQL Editor:
   `delete from public.vb_moderators where user_id = 'YOUR-USER-UUID';`

If you already deployed the earlier vb-admin Edge Function, delete it in the
Supabase Edge Functions dashboard. The new website never calls it, and the SQL
removes its old search helper.

The database function checks auth.uid() against the protected allowlist on every
request. Only authenticated callers may invoke it; non-moderators are rejected
before any account data is read. No dynamic SQL is used, and the search path is
fixed. Browser metadata, page edits, and access codes cannot grant permission.
Names and JSON are displayed as text. Only game-save JSON can be edited; the API
cannot edit credentials, Auth metadata, or moderator membership.

Search matches names/emails of accounts with game saves, 25 per page.
Delete permanently removes the ENTIRE project-wide Auth account and cascading data.
It protects self-deletion and moderator accounts, and requires typing `confirm` after displaying the selected account.
Storage ownership or other dependencies can block deletion; the transaction then
rolls back. Deletion is not a ban, and existing access tokens last until expiry.
Have players sign out before editing: a running game can upload its old save again.
Edits reject a save that changed since the editor loaded.

Run `supabase/tests/moderation.sql` in SQL Editor after installation to exercise
allow/deny behavior using disposable fixtures within a rolled-back transaction.
Also test the published site with moderator and ordinary accounts before production.
Game saves remain client-authoritative; protecting this menu does not make the
existing game economy cheat-proof.

If Mod is missing, reload the page to recheck permissions. Confirm that the UID
of the signed-in account is in vb_moderators. Setup or connection errors appear
beside the account name. Run the entire
moderation.sql installer, not just the INSERT that grants your UUID.
Local testing requires http://localhost (not opening the file directly), a matching
Supabase Redirect URL, and signing in to the account whose UUID was allowlisted.

Moderator JSON saves now update vb_saves and vb_leaderboard in the same transaction,
including players who are offline or missing a leaderboard row. Re-run the full
moderation.sql installer to update an existing deployment, then re-save any earlier
moderator edits and reopen the leaderboard. This preserves moderator membership.
Ranking fields are `ascensions` (integer 0-1000) and `rebirths` (integer 0-5).
Invalid ranking values reject the entire edit instead of leaving the board stale.

Moderator edits allow negative `credits` (money) and `tokens`. Ascensions and
rebirths still require nonnegative whole numbers within their existing limits.
