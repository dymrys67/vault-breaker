-- Optional verification: run after moderation.sql. All fixtures roll back.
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
  perform public.vb_admin(jsonb_build_object('action','save','userId',target,'data','{"credits":30}'::jsonb,'updated_at',snapshot->>'updated_at'));
  begin
    perform public.vb_admin(jsonb_build_object('action','save','userId',target,'data','{"credits":40}'::jsonb,'updated_at',snapshot->>'updated_at'));
    raise exception 'FAIL: stale save accepted';
  exception when serialization_failure then null; end;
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
