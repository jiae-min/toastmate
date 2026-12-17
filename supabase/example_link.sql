-- TEMPORARY share link (/example/): read-only snapshot of KUTM + 광화문 for anyone with the link.
-- Applied 2026-12-17. To retire the link: run the drop below and delete the example/ folder.
--   drop function if exists public.tm_example_snapshot();
create or replace function public.tm_example_snapshot() returns jsonb
language sql stable security definer set search_path = public as $$
  select
    coalesce((select jsonb_object_agg('clubs/'||id, data #- '{fee,account}' #- '{fee,holder}') from clubs where id in ('kutm','gwanghwamun')),'{}')
    || coalesce((select jsonb_object_agg('clubs/'||club_id||'/members/'||id, data || jsonb_build_object('uid', coalesce(uid::text,''), 'officer', officer)) from members where club_id in ('kutm','gwanghwamun')),'{}')
    || coalesce((select jsonb_object_agg('clubs/'||club_id||'/meetings/'||id, data) from meetings where club_id in ('kutm','gwanghwamun')),'{}')
    || coalesce((select jsonb_object_agg('clubs/'||club_id||'/notes/'||id, data) from member_notes where club_id in ('kutm','gwanghwamun')),'{}')
    || coalesce((select jsonb_object_agg('events/'||id, data) from events),'{}')
    || coalesce((select jsonb_object_agg('people/'||id, data - 'memberNo') from profiles where id = '4ba309c9-4c86-4d7a-94c5-a6db7e34bd8a'),'{}');
$$;
revoke all on function public.tm_example_snapshot() from public;
grant execute on function public.tm_example_snapshot() to anon, authenticated;
