-- 개인 기록 저장소. Supabase의 SQL Editor에 전체를 붙여 넣고 한 번 실행한다. 다시 실행해도 안전하다.

create table if not exists public.records (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null check (octet_length(data::text) < 300000),
  version integer not null default 1,
  updated_at timestamptz not null default now()
);

-- 로그인한 사람은 자기 기록만 읽고 쓴다.
alter table public.records enable row level security;
revoke all on public.records from anon, authenticated;
grant select, insert, update on public.records to authenticated;

drop policy if exists "read own" on public.records;
drop policy if exists "add own" on public.records;
drop policy if exists "change own" on public.records;
create policy "read own" on public.records for select to authenticated using ((select auth.uid()) = user_id);
create policy "add own" on public.records for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "change own" on public.records for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- 탈퇴: 로그인 정보를 지우면 기록도 함께 지워진다.
create or replace function public.delete_me() returns void
language sql security definer set search_path = ''
as $$ delete from auth.users where id = (select auth.uid()); $$;
revoke all on function public.delete_me() from public, anon;
grant execute on function public.delete_me() to authenticated;
