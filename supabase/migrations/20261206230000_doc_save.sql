-- Save your Tally data only if the copy on the server is the one this device last saw.
-- A device holding an old copy gets {ok:false, updated_at} back and must pull first,
-- so it can't overwrite changes made on another device.
create or replace function public.doc_save(doc jsonb, stamp text, prev text, tz text default 'America/New_York', app_url text default '')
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
    return jsonb_build_object('ok', true); -- this exact copy is already saved
  end if;
  if cur is distinct from coalesce(prev, '') then
    return jsonb_build_object('ok', false, 'updated_at', cur);
  end if;
  update public.docs
     set state = doc,
         updated_at = coalesce(stamp, ''),
         tz = coalesce(nullif(doc_save.tz, ''), public.docs.tz),
         app_url = coalesce(nullif(doc_save.app_url, ''), public.docs.app_url),
         saved_at = now()
   where user_id = me;
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.doc_save(jsonb, text, text, text, text) from public, anon;
grant execute on function public.doc_save(jsonb, text, text, text, text) to authenticated;
