-- Songs in Together: audio files live in a private storage bucket, one folder per shared space.
-- Paths are <space id>/<song id>/<file>. Only members of that space can upload, play or delete them.
-- The song list, lyrics and notes live in the shared space document like every other Together list.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('songs', 'songs', false, 52428800, array['audio/*'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- The space a file belongs to, from the first folder of its path (null if that isn't a space id).
create or replace function public.song_space(path text) returns uuid
language sql immutable set search_path = '' as $$
  select case when split_part(path, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then split_part(path, '/', 1)::uuid end;
$$;

drop policy if exists songs_read on storage.objects;
create policy songs_read on storage.objects for select to authenticated
  using (bucket_id = 'songs' and public.is_member(public.song_space(name)));
drop policy if exists songs_add on storage.objects;
create policy songs_add on storage.objects for insert to authenticated
  with check (bucket_id = 'songs' and public.is_member(public.song_space(name)));
drop policy if exists songs_remove on storage.objects;
create policy songs_remove on storage.objects for delete to authenticated
  using (bucket_id = 'songs' and public.is_member(public.song_space(name)));
-- No update policy: a new take is a new file.
