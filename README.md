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
- A brand-new account uploads whatever progress that browser already had.
- Players moving from the old downloaded file: open the download, Cfg -> Export Save Code, copy it,
  then on the website sign in -> Cfg -> Import Save Code.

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
