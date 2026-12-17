-- Lean reads (2026-12-17): delta sync, meetings without agenda flow, logos in storage, districts.
-- 1) updated_at is set on every update, whatever writes the row (delta sync relies on it)
create or replace function public.tm_touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
do $$ declare t text; begin
  foreach t in array array['clubs','members','meetings','events','member_notes','reflections','profiles'] loop
    execute format('drop trigger if exists z_touch on public.%I', t);
    execute format('create trigger z_touch before update on public.%I for each row execute function public.tm_touch()', t);
  end loop;
end $$;
-- 2) indexes for "changed since" and date-window reads
create index if not exists meetings_club_upd_idx on public.meetings (club_id, updated_at);
create index if not exists meetings_club_date_idx on public.meetings (club_id, (data->>'date'));
create index if not exists members_club_upd_idx on public.members (club_id, updated_at);
-- 3) meetings without the agenda flow (60% of the row); RLS of meetings applies (security_invoker)
create or replace view public.meetings_lite with (security_invoker = true) as
  select id, club_id, updated_at, data - 'flow' as data, (data ? 'flow') as has_flow from public.meetings;
grant select on public.meetings_lite to authenticated;
-- 4) club logos in file storage (public, CDN-cached); only officers of the club write to <club>/...
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('club-logos', 'club-logos', true, 1048576, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "club logos: officers write" on storage.objects;
drop policy if exists "club logos: officers update" on storage.objects;
drop policy if exists "club logos: officers delete" on storage.objects;
create policy "club logos: officers write" on storage.objects for insert to authenticated
  with check (bucket_id = 'club-logos' and public.tm_is_officer((storage.foldername(name))[1]));
create policy "club logos: officers update" on storage.objects for update to authenticated
  using (bucket_id = 'club-logos' and public.tm_is_officer((storage.foldername(name))[1]));
create policy "club logos: officers delete" on storage.objects for delete to authenticated
  using (bucket_id = 'club-logos' and public.tm_is_officer((storage.foldername(name))[1]));
-- 5) existing clubs and events are District 93
update public.clubs set data = data || '{"district":"93"}' where not (data ? 'district');
update public.events set data = data || '{"district":"93"}' where not (data ? 'district');
