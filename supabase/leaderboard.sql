-- ============================================================
--  Vault Breaker Reformed - Leaderboard
--  Run this ONCE in the Supabase project (after setup.sql):
--    Dashboard -> SQL Editor -> New query -> paste all -> Run.
--  Safe to run again.
--
--  Ranking: highest Ascension, then highest Rebirth ("A1 R4").
--  Ties: whoever reached it FIRST ranks higher. The database stamps
--  that time itself, so players can't fake it.
-- ============================================================

create table if not exists public.vb_leaderboard (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  name       text not null,
  ascensions int  not null default 0,
  rebirths   int  not null default 0,
  reached_at timestamptz not null default now(),   -- when they reached this A#R# (set by the trigger below)
  updated_at timestamptz not null default now()
);

-- Sanity limits (rebirths cap at R5 in the game).
do $$ begin
  alter table public.vb_leaderboard add constraint vb_lb_rebirths check (rebirths between 0 and 5);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.vb_leaderboard add constraint vb_lb_ascensions check (ascensions between 0 and 1000);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.vb_leaderboard add constraint vb_lb_name check (char_length(name) between 1 and 24);
exception when duplicate_object then null; end $$;

create index if not exists vb_leaderboard_rank on public.vb_leaderboard (ascensions desc, rebirths desc, reached_at asc);

-- The server, not the player, decides reached_at: it's "now" whenever the
-- player's A#R# changes, and stays the same otherwise.
create or replace function public.vb_leaderboard_stamp() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT'
     or new.ascensions is distinct from old.ascensions
     or new.rebirths   is distinct from old.rebirths then
    new.reached_at := now();
  else
    new.reached_at := old.reached_at;
  end if;
  new.updated_at := now();
  return new;
end; $$;

drop trigger if exists vb_leaderboard_stamp on public.vb_leaderboard;
create trigger vb_leaderboard_stamp before insert or update on public.vb_leaderboard
  for each row execute function public.vb_leaderboard_stamp();

-- Row Level Security: anyone can READ the board; players can only write their own row.
alter table public.vb_leaderboard enable row level security;

drop policy if exists vb_lb_select on public.vb_leaderboard;
create policy vb_lb_select on public.vb_leaderboard for select using ( true );

drop policy if exists vb_lb_insert on public.vb_leaderboard;
create policy vb_lb_insert on public.vb_leaderboard for insert
  with check ( auth.uid() = user_id );

drop policy if exists vb_lb_update on public.vb_leaderboard;
create policy vb_lb_update on public.vb_leaderboard for update
  using ( auth.uid() = user_id ) with check ( auth.uid() = user_id );

grant select on public.vb_leaderboard to anon, authenticated;
grant insert, update on public.vb_leaderboard to authenticated;

-- Make the API see the new table right away.
notify pgrst, 'reload schema';

-- To remove a cheater from the board (run in the SQL Editor):
--   delete from public.vb_leaderboard where name = 'TheirName';
