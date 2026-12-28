-- Job Agent accounts. Paste into Supabase: SQL Editor > New query > Run. Safe to run again.
-- Each person has a few saved items (resume, details, applications...), and can only ever reach their own.
-- No job site passwords: none of these items holds one.
create table if not exists public.saved (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null check (key in ('resume', 'details', 'log', 'setup', 'built')),
  value jsonb not null check (pg_column_size(value) < 1000000),
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.saved enable row level security;
revoke all on public.saved from anon, authenticated;
grant select, insert, update, delete on public.saved to authenticated;
drop policy if exists "own items only" on public.saved;
create policy "own items only" on public.saved for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Lets a signed-in person delete their account and everything in it.
create or replace function public.delete_my_account() returns void
  language sql security definer set search_path = '' as $$ delete from auth.users where id = auth.uid(); $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
