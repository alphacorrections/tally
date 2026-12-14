-- "Your bank updated" notes: the server checks SimpleFIN every few hours (the push function's hourly run).
-- news holds a note found during quiet hours until the morning; checked_at is when the server last looked.
alter table public.bank_links add column if not exists news jsonb;
alter table public.bank_links add column if not exists checked_at timestamptz;
