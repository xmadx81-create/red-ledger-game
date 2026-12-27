-- 개인 기록 저장소, 서버 채점, 전체 랭킹. Supabase의 SQL Editor에 전체를 붙여 넣고 실행한다. 다시 실행해도 기록은 지워지지 않는다.
-- 이어서 문제를 등록한다: node tools/make_questions.mjs 의 출력을 실행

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

-- ---------- 서버 채점 (설계: docs/서버채점_설계서.md) ----------
-- quiz 영역은 밖에서 읽을 수 없다. Supabase 설정의 Exposed schemas에 넣지 않는다.
create schema if not exists quiz;
revoke all on schema quiz from public, anon, authenticated;

create table if not exists quiz.stairs (
  stair integer primary key check (stair between 1 and 1000),
  era text not null,
  level text not null
);
-- 한 계단에 10개보다 많이 넣으면 도전할 때마다 역사 7개와 작품 3개를 무작위로 낸다. 바꿀 문제는 지우지 말고 live를 false로 둔다.
create table if not exists quiz.questions (
  stair integer not null references quiz.stairs,
  slot integer not null,
  text text not null,
  work boolean not null,
  options jsonb not null check (jsonb_array_length(options) = 4),
  answer integer not null check (answer between 0 and 3),
  live boolean not null default true,
  primary key (stair, slot)
);
-- items: 낸 문제와 보기 순서 [{"s": 문제, "p": [보기 번호 4개]}]. todo: 아직 오답 체크를 하지 않은 문제의 순서
-- fair: 문제를 받고 10초가 지나 제출했는지. 아니면 순위에서 0점으로 센다.
create table if not exists quiz.attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  stair integer not null references quiz.stairs,
  items jsonb not null,
  opened timestamptz not null default clock_timestamp(),
  closed timestamptz,
  picks integer[],
  score integer,
  todo integer[],
  fair boolean
);
create unique index if not exists one_open on quiz.attempts (user_id, stair) where closed is null;
create index if not exists by_user on quiz.attempts (user_id, stair, closed);
alter table quiz.stairs enable row level security;
alter table quiz.questions enable row level security;
alter table quiz.attempts enable row level security;
revoke all on all tables in schema quiz from public, anon, authenticated;

-- 오른 계단: 서버가 채점해 통과한 계단. 1~50계단은 로그인하지 않고도 오를 수 있어 이용자의 기록을 인정하지만 점수는 없다.
create or replace function quiz.top(u uuid) returns integer
language plpgsql stable set search_path = ''
as $$
declare
  passed integer := coalesce((select max(stair) from quiz.attempts where user_id = u and score >= 7), 0);
  claimed integer := 0;
begin
  begin
    select least(greatest((data #>> '{climb,top}')::integer, 0), 50) into claimed from public.records where user_id = u;
  exception when others then claimed := 0;
  end;
  return greatest(passed, coalesce(claimed, 0));
end $$;

-- 도전 하나를 게임에 보낼 모양으로 바꾼다. 정답은 넣지 않는다.
create or replace function quiz.sheet(a quiz.attempts) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object('id', a.id, 'n', a.stair, 'era', s.era, 'level', s.level,
    'tries', (select count(*) from quiz.attempts as t where t.user_id = a.user_id and t.stair = a.stair and t.closed is not null and t.id <> a.id),
    'items', (
      select jsonb_agg(jsonb_build_object('text', q.text, 'work', q.work,
        'options', (select jsonb_agg(q.options -> (p.v)::integer order by p.k) from jsonb_array_elements_text(i.v -> 'p') with ordinality as p (v, k))) order by i.k)
      from jsonb_array_elements(a.items) with ordinality as i (v, k)
      join quiz.questions as q on q.stair = a.stair and q.slot = (i.v ->> 's')::integer))
  from quiz.stairs as s where s.stair = a.stair;
$$;

-- 이용자가 지금 있는 자리에 고른 답이 맞는지
create or replace function quiz.is_right(a quiz.attempts, item integer, pick integer) returns boolean
language sql stable set search_path = ''
as $$
  select coalesce((select q.answer = (a.items -> item -> 'p' ->> pick)::integer from quiz.questions as q
    where q.stair = a.stair and q.slot = (a.items -> item ->> 's')::integer), false);
$$;

create or replace function quiz.me() returns uuid
language plpgsql stable set search_path = ''
as $$ begin
  if (select auth.uid()) is null then raise exception 'login required' using errcode = '42501'; end if;
  return (select auth.uid());
end $$;

-- 계단을 시작한다. 제출하지 않은 도전이 있으면 같은 문제를 다시 준다.
-- state: open(풀기), review(오답 체크가 남음), passed(이미 통과), locked(앞 계단을 못 오름), none(없는 계단), slow(너무 잦음)
create or replace function public.start_stair(n integer) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  u uuid := quiz.me();
  t integer;
  a quiz.attempts;
begin
  perform pg_advisory_xact_lock(hashtextextended(u::text, 0));
  t := quiz.top(u);
  if not exists (select 1 from quiz.stairs as s where s.stair = n) then return jsonb_build_object('state', 'none', 'top', t); end if;
  if n > t + 1 then return jsonb_build_object('state', 'locked', 'top', t); end if;
  select * into a from quiz.attempts as x where x.user_id = u and x.stair = n order by x.closed desc nulls first limit 1;
  if a.id is not null and a.closed is null then return quiz.sheet(a) || jsonb_build_object('state', 'open'); end if;
  if a.score >= 7 then return jsonb_build_object('state', 'passed', 'top', t); end if;
  if cardinality(a.todo) > 0 then
    return quiz.sheet(a) || jsonb_build_object('state', 'review', 'right', a.score, 'a', a.picks, 'left', a.todo);
  end if;
  if (select count(*) from quiz.attempts as x where x.user_id = u and x.opened > now() - interval '1 hour') >= 30 then
    return jsonb_build_object('state', 'slow', 'top', t);
  end if;
  insert into quiz.attempts (user_id, stair, items)
  select u, n, jsonb_agg(jsonb_build_object('s', q.slot,
      -- q.slot을 넣어야 문제마다 다시 섞는다
      'p', (select jsonb_agg(k order by random()) from generate_series(0, 3) as k where q.slot is not null)) order by q.slot)
  from (
    select slot, work, row_number() over (partition by work order by random()) as pull
    from quiz.questions where stair = n and live
  ) as q
  where q.pull <= case when q.work then 3 else 7 end
  having count(*) = 10
  returning * into a;
  if a.id is null then return jsonb_build_object('state', 'none', 'top', t); end if;
  return quiz.sheet(a) || jsonb_build_object('state', 'open');
end $$;

-- 답 10개를 내고 채점받는다. 같은 도전을 다시 내면 처음 결과를 준다.
create or replace function public.submit_stair(attempt uuid, picks integer[]) returns jsonb
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_variable
declare
  u uuid := quiz.me();
  a quiz.attempts;
  wrong integer[];
begin
  select * into a from quiz.attempts as x where x.id = attempt and x.user_id = u for update;
  if a.id is null then return jsonb_build_object('state', 'gone'); end if;
  if a.closed is null then
    if cardinality(picks) is distinct from 10 or exists (select 1 from unnest(picks) as p where p is null or p not between 0 and 3) then
      raise exception 'ten picks required' using errcode = '22023';
    end if;
    wrong := array(select k - 1 from generate_series(1, 10) as k where not quiz.is_right(a, k - 1, picks[k]) order by k);
    update quiz.attempts as x set picks = submit_stair.picks, score = 10 - cardinality(wrong), todo = wrong,
      closed = clock_timestamp(), fair = clock_timestamp() - x.opened >= interval '10 seconds'
    where x.id = a.id returning x.* into a;
    perform quiz.rank(u);
  end if;
  return jsonb_build_object('state', 'done', 'n', a.stair, 'right', a.score, 'left', a.todo, 'a', a.picks, 'fair', a.fair,
    'at', floor(extract(epoch from a.closed) * 1000), 'more', exists (select 1 from quiz.stairs as s where s.stair = a.stair + 1));
end $$;

-- 오답 체크: 고른 답이 맞는지만 알려 준다.
create or replace function public.check_answer(attempt uuid, item integer, pick integer) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  u uuid := quiz.me();
  a quiz.attempts;
  good boolean;
begin
  select * into a from quiz.attempts as x where x.id = attempt and x.user_id = u and x.closed is not null for update;
  if a.id is null then return jsonb_build_object('state', 'gone'); end if;
  good := quiz.is_right(a, item, pick);
  if good then update quiz.attempts as x set todo = array_remove(x.todo, item) where x.id = a.id; end if;
  return jsonb_build_object('state', 'done', 'good', good);
end $$;

-- 내 도전 기록 [계단, 맞힌 수, 시각, 1 또는 2(순위에서 0점)]
create or replace function public.my_attempts() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('top', quiz.top(quiz.me()), 'log', coalesce((
    select jsonb_agg(jsonb_build_array(a.stair, a.score, floor(extract(epoch from a.closed) * 1000), case when a.fair then 1 else 2 end) order by a.closed)
    from quiz.attempts as a where a.user_id = quiz.me() and a.closed is not null), '[]'));
$$;

-- 지금 열린 마지막 계단. 로그인하지 않아도 볼 수 있다.
create or replace function public.last_stair() returns integer
language sql stable security definer set search_path = ''
as $$ select coalesce(max(stair), 0) from quiz.stairs; $$;

-- ---------- 전체 랭킹 ----------
-- 참가하기를 누른 사람만 올라간다. 표는 직접 읽거나 쓸 수 없고, 아래 함수로만 채우고 보여 준다.
-- 부적절한 별명은 Table Editor에서 hidden을 true로 바꾸면 순위에서 빠진다.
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

-- 이용자의 기록에서는 별명, 캐릭터, 참가 여부만 가져오고 점수는 서버가 채점한 도전으로만 계산한다.
-- 점수: 통과한 계단마다 첫 도전 점수를 더한다. 계산법은 game/store.js의 totals와 같아야 한다. top: 서버 채점으로 통과한 계단 수
create or replace function quiz.rank(u uuid) returns void
language plpgsql set search_path = ''
as $$
declare
  me jsonb := (select data -> 'me' from public.records where user_id = u);
begin
  if coalesce(me ->> 'rank', '0') <> '1' or btrim(coalesce(me ->> 'n', '')) = '' then
    delete from public.ranks where user_id = u and not hidden;
    return;
  end if;
  insert into public.ranks as r (user_id, name, look, top, score, once, tries)
  select u, left(me ->> 'n', 12),
    jsonb_build_object('c', left(me ->> 'c', 1), 'o', case when length(me ->> 'o') < 60 then me -> 'o' end),
    count(*), coalesce(sum(f.points), 0), count(*) filter (where f.points >= 70), coalesce(sum(f.tries), 0)
  from (
    select distinct on (a.stair) case when a.fair then a.score * 10 else 0 end as points,
      count(*) over (partition by a.stair) as tries, max(a.score) over (partition by a.stair) as best
    from quiz.attempts as a where a.user_id = u and a.closed is not null
    order by a.stair, a.closed
  ) as f where f.best >= 7
  on conflict (user_id) do update set name = excluded.name, look = excluded.look, top = excluded.top,
    score = excluded.score, once = excluded.once, tries = excluded.tries,
    since = case when r.score = excluded.score then r.since else now() end;
exception when others then
  null; -- 순위를 계산하지 못해도 채점과 기록 저장은 막지 않는다.
end $$;

create or replace function public.rank_me() returns trigger
language plpgsql security definer set search_path = ''
as $$ begin perform quiz.rank(new.user_id); return new; end $$;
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

revoke all on all functions in schema quiz from public, anon, authenticated;
revoke all on function public.rank_me(), public.start_stair(integer), public.submit_stair(uuid, integer[]),
  public.check_answer(uuid, integer, integer), public.my_attempts(), public.last_stair(), public.leaderboard() from public, anon, authenticated;
grant execute on function public.start_stair(integer), public.submit_stair(uuid, integer[]),
  public.check_answer(uuid, integer, integer), public.my_attempts() to authenticated;
grant execute on function public.last_stair(), public.leaderboard() to anon, authenticated;

-- 시범 운영 때 휴대폰 기록으로 계산한 순위를 서버 채점 기록으로 다시 계산한다.
select count(quiz.rank(user_id)) as "다시 계산한 사람" from public.records;
