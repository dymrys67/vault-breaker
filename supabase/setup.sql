-- ============================================================
--  Vault Breaker Reformed - Supabase setup
--  Run this ONCE in the Supabase project:
--    Dashboard -> SQL Editor -> New query -> paste all -> Run.
--  Safe to run again. Everything is prefixed "vb_" so it can't clash
--  with other games/tables in the same project.
-- ============================================================

-- One row per player: their whole game save as JSON.
create table if not exists public.vb_saves (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Keep saves a sane size (a normal save is a few KB).
do $$ begin
  alter table public.vb_saves add constraint vb_saves_size check (pg_column_size(data) < 1000000);
exception when duplicate_object then null; end $$;

-- Row Level Security: each signed-in player can only see and change their own save.
alter table public.vb_saves enable row level security;

drop policy if exists vb_saves_select on public.vb_saves;
create policy vb_saves_select on public.vb_saves for select
  using ( auth.uid() = user_id );

drop policy if exists vb_saves_insert on public.vb_saves;
create policy vb_saves_insert on public.vb_saves for insert
  with check ( auth.uid() = user_id );

drop policy if exists vb_saves_update on public.vb_saves;
create policy vb_saves_update on public.vb_saves for update
  using ( auth.uid() = user_id ) with check ( auth.uid() = user_id );

grant select, insert, update on public.vb_saves to authenticated;
