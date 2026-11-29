-- Earlier copies of your data, kept by the database itself.
-- Before a save replaces your document, the old one is copied here, at most once every 12 hours,
-- and the newest 30 copies are kept (about two weeks of daily use). A bad save, a sync mix-up
-- between two devices, or a bug can then be undone from Settings → Your data.
-- Shared Together spaces get the same, so a bad merge can be rolled back too.

create table if not exists public.doc_versions (
  id        bigserial primary key,
  user_id   uuid not null references auth.users(id) on delete cascade,
  state     jsonb not null,
  saved_at  timestamptz not null default now()
);
create index if not exists doc_versions_user on public.doc_versions (user_id, saved_at desc);
alter table public.doc_versions enable row level security;
drop policy if exists doc_versions_own on public.doc_versions;
create policy doc_versions_own on public.doc_versions for select to authenticated using (user_id = (select auth.uid()));
-- No insert, update or delete policy: only the trigger below writes here.

create table if not exists public.space_versions (
  id        bigserial primary key,
  space_id  uuid not null references public.spaces(id) on delete cascade,
  state     jsonb not null,
  saved_at  timestamptz not null default now()
);
create index if not exists space_versions_space on public.space_versions (space_id, saved_at desc);
alter table public.space_versions enable row level security;
drop policy if exists space_versions_member on public.space_versions;
create policy space_versions_member on public.space_versions for select to authenticated using (public.is_member(space_id));

create or replace function public.keep_doc_version() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.state is distinct from new.state
     and not exists (select 1 from public.doc_versions v where v.user_id = old.user_id and v.saved_at > now() - interval '12 hours') then
    insert into public.doc_versions (user_id, state) values (old.user_id, old.state);
    delete from public.doc_versions d where d.user_id = old.user_id
      and d.id not in (select v.id from public.doc_versions v where v.user_id = old.user_id order by v.saved_at desc limit 30);
  end if;
  return new;
end $$;

create or replace function public.keep_space_version() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.state is distinct from new.state
     and not exists (select 1 from public.space_versions v where v.space_id = old.id and v.saved_at > now() - interval '12 hours') then
    insert into public.space_versions (space_id, state) values (old.id, old.state);
    delete from public.space_versions d where d.space_id = old.id
      and d.id not in (select v.id from public.space_versions v where v.space_id = old.id order by v.saved_at desc limit 30);
  end if;
  return new;
end $$;

drop trigger if exists docs_keep_version on public.docs;
create trigger docs_keep_version before update on public.docs for each row execute function public.keep_doc_version();
drop trigger if exists spaces_keep_version on public.spaces;
create trigger spaces_keep_version before update on public.spaces for each row execute function public.keep_space_version();

revoke all on function public.keep_doc_version() from public, anon, authenticated;
revoke all on function public.keep_space_version() from public, anon, authenticated;
grant select on public.doc_versions, public.space_versions to authenticated;
revoke all on public.doc_versions, public.space_versions from anon;
