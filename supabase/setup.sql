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

-- 전체 랭킹. 참가하기를 누른 사람만 올라간다. 표는 직접 읽거나 쓸 수 없고, 아래 함수로만 채우고 보여 준다.
-- 부적절한 별명이나 조작한 기록은 Table Editor에서 hidden을 true로 바꾸면 순위에서 빠진다.
create table if not exists public.ranks (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null,
  look jsonb not null,
  top integer not null,
  score integer not null,
  once integer not null,
  tries integer not null,
  since timestamptz not null default now(),
  hidden boolean not null default false
);
alter table public.ranks enable row level security;
revoke all on public.ranks from anon, authenticated;

-- 기록을 저장할 때마다 순위를 다시 계산한다. 계산법은 game/store.js의 totals와 같아야 한다.
-- 점수: 통과한 계단마다 첫 도전 점수를 더한다. 도전 기록이 없는 옛 계단은 70점으로 센다.
create or replace function public.rank_me() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  me jsonb := new.data -> 'me';
  t integer;
begin
  if coalesce(me ->> 'rank', '0') <> '1' or btrim(coalesce(me ->> 'n', '')) = '' then
    delete from public.ranks where user_id = new.user_id and not hidden;
    return new;
  end if;
  t := least(greatest((new.data #>> '{climb,top}')::integer, 0), 1000);
  insert into public.ranks as r (user_id, name, look, top, score, once, tries)
  select new.user_id, left(me ->> 'n', 12),
    jsonb_build_object('c', left(me ->> 'c', 1), 'o', case when length(me ->> 'o') < 60 then me -> 'o' end),
    t, coalesce(sum(f.points), 0) + (t - count(*)) * 70, count(*) filter (where f.points >= 70), coalesce(sum(f.tries), 0)
  from (
    select distinct on (x.n) x.points, count(*) over (partition by x.n) as tries
    from (
      select (e ->> 0)::integer as n, least(greatest((e ->> 1)::integer, 0), 10) * 10 as points, (e ->> 2)::bigint as at
      from jsonb_array_elements(coalesce(new.data -> 'log', '[]')) as e
    ) as x
    where x.n between 1 and t
    order by x.n, x.at
  ) as f
  on conflict (user_id) do update set name = excluded.name, look = excluded.look, top = excluded.top,
    score = excluded.score, once = excluded.once, tries = excluded.tries,
    since = case when r.score = excluded.score then r.since else now() end;
  return new;
exception when others then
  return new; -- 순위를 계산하지 못해도 기록 저장은 막지 않는다.
end $$;
revoke all on function public.rank_me() from public, anon, authenticated;
drop trigger if exists rank_me on public.records;
create trigger rank_me after insert or update on public.records for each row execute function public.rank_me();

-- 50위까지와 나, 내 바로 앞사람. 이용자 번호는 돌려주지 않는다.
create or replace function public.leaderboard()
returns table (place bigint, name text, look jsonb, top integer, score integer, once integer, me boolean, people bigint)
language sql stable security definer set search_path = ''
as $$
  with b as (
    select r.*, rank() over (order by r.score desc, r.once desc, r.tries) as place,
      row_number() over (order by r.score desc, r.once desc, r.tries, r.since, r.user_id) as line,
      count(*) over () as people, r.user_id is not distinct from (select auth.uid()) as me
    from public.ranks as r where not r.hidden
  )
  select b.place, b.name, b.look, b.top, b.score, b.once, b.me, b.people from b
  where b.line <= 50 or b.line between (select m.line - 1 from b as m where m.me) and (select m.line from b as m where m.me)
  order by b.line;
$$;
revoke all on function public.leaderboard() from public;
grant execute on function public.leaderboard() to anon, authenticated;
