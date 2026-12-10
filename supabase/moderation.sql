-- Paste this entire file into Supabase SQL Editor and Run (after setup.sql and leaderboard.sql).
begin;
create table if not exists public.vb_moderators (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.vb_moderators enable row level security;
revoke all on public.vb_moderators from public, anon, authenticated;
grant select on public.vb_moderators to service_role;

-- Remove the earlier Edge Function's helper, if it was installed.
drop function if exists public.vb_admin_search(text, integer);

create or replace function public.vb_admin(body jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  action text := body->>'action';
  target uuid;
  query_text text;
  page_number integer;
  result jsonb;
  saved public.vb_saves%rowtype;
  stamp timestamptz;
  rank_ascensions integer;
  rank_rebirths integer;
  player_name text;
  name_parts text[];
begin
  -- Never accept an actor ID or role from the browser. Auth supplies the caller.
  -- Lock membership for this transaction so revocation waits for in-flight work.
  perform 1 from public.vb_moderators where user_id = actor for share;
  if actor is null or not found then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if jsonb_typeof(body) is distinct from 'object' or octet_length(body::text) > 900000 then
    raise exception 'Invalid or oversized request' using errcode = '22023';
  end if;
  if action = 'access' then return jsonb_build_object('allowed', true); end if;

  if action = 'search' then
    query_text := body->>'query';
    if jsonb_typeof(body->'query') is distinct from 'string' or length(query_text) > 200
       or coalesce(body->>'page', '') !~ '^[0-9]{1,6}$' then
      raise exception 'Invalid search' using errcode = '22023';
    end if;
    page_number := (body->>'page')::integer;
    if page_number > 100000 then raise exception 'Invalid page'; end if;
    select coalesce(jsonb_agg(to_jsonb(u)), '[]'::jsonb) into result from (
      select a.id, a.email,
        coalesce(a.raw_user_meta_data->>'full_name', a.raw_user_meta_data->>'name', '') as name
      from auth.users a join public.vb_saves s on s.user_id = a.id
      where strpos(lower(coalesce(a.email, '')), lower(query_text)) > 0
         or strpos(lower(coalesce(a.raw_user_meta_data->>'full_name', a.raw_user_meta_data->>'name', '')), lower(query_text)) > 0
      order by a.id limit 25 offset page_number * 25
    ) u;
    return jsonb_build_object('users', result);
  end if;

  if action is null or action not in ('read', 'save', 'delete') then
    raise exception 'Invalid action' using errcode = '22023';
  end if;
  target := (body->>'userId')::uuid;
  select * into saved from public.vb_saves where user_id = target for update;
  if not found then raise exception 'Game user not found' using errcode = 'P0002'; end if;
  if action = 'read' then
    return jsonb_build_object('data', saved.data, 'updated_at', saved.updated_at);
  end if;
  if action = 'save' then
    if jsonb_typeof(body->'data') is distinct from 'object'
       or jsonb_typeof(body->'data'->'credits') is distinct from 'number' then
      raise exception 'Expected a save object with numeric credits' using errcode = '22023';
    end if;
    -- Moderator edits may put money and tokens below zero. Ranking stays nonnegative.
    if body->'data' ? 'tokens' and jsonb_typeof(body->'data'->'tokens') is distinct from 'number' then
      raise exception 'Tokens must be a number' using errcode = '22023';
    end if;
    if saved.updated_at is distinct from (body->>'updated_at')::timestamptz then
      raise exception 'Save changed. Reload before editing.' using errcode = '40001';
    end if;
    if body->'data' ? 'ascension' then
      raise exception 'Use the JSON field ascensions (plural), not ascension' using errcode = '22023';
    end if;
    if (body->'data' ? 'ascensions' and jsonb_typeof(body->'data'->'ascensions') is distinct from 'number')
       or (body->'data' ? 'rebirths' and jsonb_typeof(body->'data'->'rebirths') is distinct from 'number')
       or coalesce(body->'data'->>'ascensions', '0') !~ '^[0-9]{1,4}$'
       or coalesce(body->'data'->>'rebirths', '0') !~ '^[0-9]$' then
      raise exception 'Ascensions must be a whole number from 0 to 1000; rebirths from 0 to 5' using errcode = '22023';
    end if;
    rank_ascensions := coalesce(body->'data'->>'ascensions', '0')::integer;
    rank_rebirths := coalesce(body->'data'->>'rebirths', '0')::integer;
    if rank_ascensions > 1000 or rank_rebirths > 5 then
      raise exception 'Ascensions must be between 0 and 1000; rebirths between 0 and 5' using errcode = '22023';
    end if;
    if to_regclass('public.vb_leaderboard') is null then
      raise exception 'Install supabase/leaderboard.sql before saving moderator edits';
    end if;
    select coalesce(nullif(btrim(coalesce(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name')), ''), 'Player')
      into player_name from auth.users where id = target;
    name_parts := regexp_split_to_array(player_name, '\s+');
    player_name := left(name_parts[1], 18);
    if array_length(name_parts, 1) > 1 then
      player_name := player_name || ' ' || upper(left(name_parts[array_length(name_parts, 1)], 1)) || '.';
    end if;
    stamp := clock_timestamp();
    update public.vb_saves set data = body->'data', updated_at = stamp where user_id = target;
    -- Atomic with the save: any board failure rolls back the whole edit.
    -- Preserve existing display names; the board trigger controls reached_at.
    insert into public.vb_leaderboard (user_id, name, ascensions, rebirths)
      values (target, player_name, rank_ascensions, rank_rebirths)
      on conflict (user_id) do update
      set ascensions = excluded.ascensions, rebirths = excluded.rebirths;
    return jsonb_build_object('updated_at', stamp, 'leaderboard_updated', true);
  end if;

  if target = actor or body->>'confirm' is distinct from target::text then
    raise exception 'Confirm user ID; self-deletion is disabled' using errcode = '42501';
  end if;
  -- Serialize deletion with moderator additions (which take an FK lock here).
  perform 1 from auth.users where id = target for update;
  if exists (select 1 from public.vb_moderators where user_id = target) then
    raise exception 'Remove moderator access in Supabase before deleting this account' using errcode = '42501';
  end if;
  -- Project-wide account deletion. FK cascades remove saves/identities/sessions.
  -- Storage ownership or non-cascading dependencies may prevent deletion.
  delete from auth.users where id = target;
  return jsonb_build_object('deleted', true);
end;
$$;
revoke all on function public.vb_admin(jsonb) from public, anon, authenticated;
grant execute on function public.vb_admin(jsonb) to authenticated;
commit;

-- AFTER installation, grant access by running this with your real Auth user UUID:
-- insert into public.vb_moderators (user_id) values ('YOUR-USER-UUID') on conflict do nothing;
-- Revoke access:
-- delete from public.vb_moderators where user_id = 'YOUR-USER-UUID';
