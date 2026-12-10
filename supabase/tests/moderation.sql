-- Optional verification: run after leaderboard.sql and moderation.sql. All fixtures roll back.
begin;
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, raw_user_meta_data) values
    (a, a::text || '@example.invalid', '{"full_name":"Moderator test"}'),
    (b, b::text || '@example.invalid', '{"full_name":"<script>alert(1)</script>"}');
  insert into public.vb_saves (user_id, data) values (a, '{"credits":10}'), (b, '{"credits":20}');
  insert into public.vb_moderators (user_id) values (a);
  perform set_config('vb.test_admin', a::text, true);
  perform set_config('vb.test_player', b::text, true);
end $$;

set local role anon;
do $$ begin
  begin
    perform public.vb_admin('{"action":"access"}');
    raise exception 'FAIL: anonymous invocation succeeded';
  exception when insufficient_privilege then null; end;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('vb.test_player'), true);
do $$ declare action text; begin
  foreach action in array array['access','search','read','save','delete'] loop
    begin
      perform public.vb_admin(jsonb_build_object('action',action,'allowed',true,'userId',current_setting('vb.test_admin')));
      raise exception 'FAIL: ordinary user action succeeded';
    exception when insufficient_privilege then null; end;
  end loop;
  begin
    insert into public.vb_moderators values (current_setting('vb.test_player')::uuid);
    raise exception 'FAIL: self-promotion succeeded';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claim.sub', current_setting('vb.test_admin'), true);
do $$
declare target text := current_setting('vb.test_player'); snapshot jsonb; results jsonb;
begin
  if public.vb_admin('{"action":"access"}')->>'allowed' <> 'true' then raise exception 'FAIL: moderator denied'; end if;
  results := public.vb_admin(jsonb_build_object('action','search','query',target,'page',0));
  if jsonb_array_length(results->'users') <> 1 then raise exception 'FAIL: search'; end if;
  snapshot := public.vb_admin(jsonb_build_object('action','read','userId',target));
  perform public.vb_admin(jsonb_build_object('action','save','userId',target,'data','{"credits":30,"ascensions":3,"rebirths":2}'::jsonb,'updated_at',snapshot->>'updated_at'));
  begin
    perform public.vb_admin(jsonb_build_object('action','save','userId',target,'data','{"credits":40}'::jsonb,'updated_at',snapshot->>'updated_at'));
    raise exception 'FAIL: stale save accepted';
  exception when serialization_failure then null; end;
  if not exists (select 1 from public.vb_leaderboard where user_id = target::uuid and ascensions = 3 and rebirths = 2) then
    raise exception 'FAIL: moderator edit did not create the leaderboard row';
  end if;
  snapshot := public.vb_admin(jsonb_build_object('action','read','userId',target));
  results := public.vb_admin(jsonb_build_object('action','save','userId',target,'data','{"credits":30,"ascensions":4,"rebirths":1}'::jsonb,'updated_at',snapshot->>'updated_at'));
  if results->>'leaderboard_updated' is distinct from 'true'
     or not exists (select 1 from public.vb_leaderboard where user_id = target::uuid and ascensions = 4 and rebirths = 1) then
    raise exception 'FAIL: moderator edit did not update the existing leaderboard row';
  end if;
  snapshot := public.vb_admin(jsonb_build_object('action','read','userId',target));
  for results in select value from jsonb_array_elements('[{"credits":30,"ascensions":1001},{"credits":30,"ascensions":2.5},{"credits":30,"ascensions":-1},{"credits":30,"ascensions":null},{"credits":30,"rebirths":6},{"credits":30,"rebirths":-1},{"credits":30,"ascension":5}]'::jsonb) loop
    begin
      perform public.vb_admin(jsonb_build_object('action','save','userId',target,'data',results,'updated_at',snapshot->>'updated_at'));
      raise exception 'FAIL: invalid ranking accepted';
    exception when invalid_parameter_value then null; end;
  end loop;
  if public.vb_admin(jsonb_build_object('action','read','userId',target)) is distinct from snapshot
     or not exists (select 1 from public.vb_leaderboard where user_id = target::uuid and ascensions = 4 and rebirths = 1) then
    raise exception 'FAIL: invalid ranking changed the save or board';
  end if;
  results := public.vb_admin(jsonb_build_object('action','save','userId',target,'data','{"credits":-500,"tokens":-25.5,"ascensions":4,"rebirths":1}'::jsonb,'updated_at',snapshot->>'updated_at'));
  snapshot := public.vb_admin(jsonb_build_object('action','read','userId',target));
  if (snapshot->'data'->>'credits')::numeric <> -500 or (snapshot->'data'->>'tokens')::numeric <> -25.5 then
    raise exception 'FAIL: negative money or tokens were not preserved';
  end if;
  if not exists (select 1 from public.vb_leaderboard where user_id = target::uuid and ascensions = 4 and rebirths = 1) then
    raise exception 'FAIL: negative currency changed the leaderboard rank';
  end if;
  begin
    perform public.vb_admin(jsonb_build_object('action','delete','userId',current_setting('vb.test_admin'),'confirm',current_setting('vb.test_admin')));
    raise exception 'FAIL: self-deletion allowed';
  exception when insufficient_privilege then null; end;
  perform public.vb_admin(jsonb_build_object('action','delete','userId',target,'confirm',target));
end $$;
reset role;
delete from public.vb_moderators where user_id = current_setting('vb.test_admin')::uuid;
set local role authenticated;
do $$ begin
  begin
    perform public.vb_admin('{"action":"access"}');
    raise exception 'FAIL: revoked moderator retained access';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
select 'Moderator SQL checks passed; test data rolled back.' as result;
