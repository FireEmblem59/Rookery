-- Run once in the Supabase SQL editor. One generic table; each user can only see and change their own rows.
create table if not exists public.user_docs (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, id)
);
alter table public.user_docs enable row level security;
create policy "users manage their own docs" on public.user_docs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
