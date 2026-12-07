-- Your data is now only written through doc_save, which checks it isn't overwriting a newer copy.
-- An old copy of the app still cached on some device can read but no longer write the table directly.
revoke insert, update, delete on public.docs from authenticated;
grant select on public.docs to authenticated;
