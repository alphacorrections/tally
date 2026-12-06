-- Earlier copies, closing the 12-hour gap:
-- a copy is also kept right before a save that shrinks the data by 30% or more,
-- and right before the app goes back to an earlier copy (the app asks for it with keep = true),
-- so going back can always be undone. Still the newest 30 copies.
-- Together gets the same, plus space_restore to go back to one of its copies.

create or replace function public.keep_doc_version() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.state is distinct from new.state and (
       coalesce(current_setting('tally.keep_copy', true), '') = '1'
       or octet_length(new.state::text) < 0.7 * octet_length(old.state::text)
       or not exists (select 1 from public.doc_versions v where v.user_id = old.user_id and v.saved_at > now() - interval '12 hours')) then
    insert into public.doc_versions (user_id, state) values (old.user_id, old.state);
    delete from public.doc_versions d where d.user_id = old.user_id
      and d.id not in (select v.id from public.doc_versions v where v.user_id = old.user_id order by v.saved_at desc, v.id desc limit 30);
  end if;
  return new;
end $$;

create or replace function public.keep_space_version() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.state is distinct from new.state and (
       coalesce(current_setting('tally.keep_copy', true), '') = '1'
       or octet_length(new.state::text) < 0.7 * octet_length(old.state::text)
       or not exists (select 1 from public.space_versions v where v.space_id = old.id and v.saved_at > now() - interval '12 hours')) then
    insert into public.space_versions (space_id, state) values (old.id, old.state);
    delete from public.space_versions d where d.space_id = old.id
      and d.id not in (select v.id from public.space_versions v where v.space_id = old.id order by v.saved_at desc, v.id desc limit 30);
  end if;
  return new;
end $$;

-- doc_save gains keep: true keeps a copy of what's on the server before this save replaces it
drop function if exists public.doc_save(jsonb, text, text, text, text);
create or replace function public.doc_save(doc jsonb, stamp text, prev text, tz text default 'America/New_York', app_url text default '', keep boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  cur text;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if doc is null or jsonb_typeof(doc) <> 'object' then
    raise exception 'Nothing to save' using errcode = '22023';
  end if;
  select d.updated_at into cur from public.docs d where d.user_id = me for update;
  if not found then
    insert into public.docs (user_id, state, updated_at, tz, app_url)
    values (me, doc, coalesce(stamp, ''), coalesce(nullif(tz, ''), 'America/New_York'), coalesce(app_url, ''))
    on conflict (user_id) do nothing;
    if not found then
      select d.updated_at into cur from public.docs d where d.user_id = me;
      return jsonb_build_object('ok', false, 'updated_at', cur);
    end if;
    return jsonb_build_object('ok', true);
  end if;
  if cur = coalesce(stamp, '') then
    return jsonb_build_object('ok', true);
  end if;
  if cur is distinct from coalesce(prev, '') then
    return jsonb_build_object('ok', false, 'updated_at', cur);
  end if;
  if keep then
    perform set_config('tally.keep_copy', '1', true);
  end if;
  update public.docs
     set state = doc,
         updated_at = coalesce(stamp, ''),
         tz = coalesce(nullif(doc_save.tz, ''), public.docs.tz),
         app_url = coalesce(nullif(doc_save.app_url, ''), public.docs.app_url),
         saved_at = now()
   where user_id = me;
  perform set_config('tally.keep_copy', '', true);
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.doc_save(jsonb, text, text, text, text, boolean) from public, anon;
grant execute on function public.doc_save(jsonb, text, text, text, text, boolean) to authenticated;

-- Go back to an earlier copy of a shared space. Every item in the copy is re-stamped now so the
-- merge keeps it, and items added since are marked deleted so a device's next save can't bring
-- them back. The people list is left as it is now. What's there now is kept as a copy first.
create or replace function public.space_restore(sid uuid, version_id bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v jsonb;
  cur jsonb;
  stamp text := to_char(clock_timestamp() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  res jsonb;
begin
  if not public.is_member(sid) then
    raise exception 'Not your shared space' using errcode = '42501';
  end if;
  select sv.state into v from public.space_versions sv where sv.id = version_id and sv.space_id = sid;
  if v is null or jsonb_typeof(v) <> 'object' then
    raise exception 'That copy isn''t there anymore' using errcode = '22023';
  end if;
  select s.state into cur from public.spaces s where s.id = sid for update;
  if cur is null or jsonb_typeof(cur) <> 'object' then cur := '{}'::jsonb; end if;
  select jsonb_build_object('v', 1, 'updatedAt', stamp) || coalesce(jsonb_object_agg(q.k, q.arr), '{}'::jsonb) into res
  from (
    select ks.k,
      case when ks.k = 'people' then coalesce(cur->'people', '[]'::jsonb) else
        coalesce((select jsonb_agg(x.e || jsonb_build_object('upd', stamp))
                  from jsonb_array_elements(case when jsonb_typeof(v->ks.k) = 'array' then v->ks.k else '[]'::jsonb end) x(e)), '[]'::jsonb)
        || coalesce((select jsonb_agg(y.e || jsonb_build_object('del', true, 'upd', stamp))
                  from jsonb_array_elements(case when jsonb_typeof(cur->ks.k) = 'array' then cur->ks.k else '[]'::jsonb end) y(e)
                  where not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(v->ks.k) = 'array' then v->ks.k else '[]'::jsonb end) z(e) where z.e->>'id' = y.e->>'id')), '[]'::jsonb)
      end as arr
    from (select jsonb_object_keys(v) as k union select jsonb_object_keys(cur)) ks
    where jsonb_typeof(v->ks.k) = 'array' or jsonb_typeof(cur->ks.k) = 'array'
  ) q;
  perform set_config('tally.keep_copy', '1', true);
  update public.spaces set state = res, saved_at = now() where id = sid;
  perform set_config('tally.keep_copy', '', true);
  return res;
end $$;
revoke all on function public.space_restore(uuid, bigint) from public, anon;
grant execute on function public.space_restore(uuid, bigint) to authenticated;
