-- 개인 기록 저장소, 서버 채점, 전체 랭킹. Supabase의 SQL Editor에 전체를 붙여 넣고 실행한다. 다시 실행해도 기록은 지워지지 않는다.
-- 이어서 문제를 등록한다: 운영 현황 화면에서 문제 파일을 올린다 (docs/로그인_설정_안내.md 6절)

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

-- 분야: 1 천 계단, 2부터는 단계를 골라서 푸는 분야
create table if not exists quiz.topics (id integer primary key, name text not null);
insert into quiz.topics values (1, '천 계단') on conflict (id) do update set name = excluded.name;
-- 계단 번호: 천 계단은 1~1000. 다른 분야는 분야×1000 + 단계×10 + 난이도(1 쉬움, 2 보통, 3 어려움). 예: 2071은 세계사 7단계 쉬움
create table if not exists quiz.stairs (
  stair integer primary key,
  era text not null,
  level text not null
);
-- size: 한 번에 푸는 문제 수. 천 계단은 3(백 계단마다 있는 보스 퀴즈는 10), 분야별 지식 대결은 10
alter table quiz.stairs add column if not exists size integer not null default 10;
alter table quiz.stairs drop constraint if exists stairs_stair_check;
create or replace function quiz.topic_of(n integer) returns integer language sql immutable set search_path = ''
as $$ select case when n <= 1000 then 1 else n / 1000 end; $$;
-- 한 계단에 size보다 많이 넣으면 도전할 때마다 size개를 무작위로 낸다. 잠시 뺄 문제는 live를 false로 둔다. cat: 문제의 분야, why: 맞힌 사람에게만 보여 주는 해설
create table if not exists quiz.questions (
  stair integer not null references quiz.stairs,
  slot integer not null,
  text text not null,
  work boolean not null default false, -- 지금은 쓰지 않는다
  options jsonb not null check (jsonb_array_length(options) = 4),
  answer integer not null check (answer between 0 and 3),
  live boolean not null default true,
  primary key (stair, slot)
);
alter table quiz.questions alter work set default false, add column if not exists cat text, add column if not exists why text;
-- items: 낸 문제와 보기 순서 [{"s": 문제, "p": [보기 번호 4개]}]. todo: 아직 오답 체크를 하지 않은 문제의 순서
-- fair: 문제마다 1초가 넘게 걸렸는지. 아니면 순위에서 0점으로 센다.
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
-- 문제 수가 바뀌어도 지난 도전의 통과 여부가 달라지지 않게, 도전할 때의 문제 수를 적어 둔다.
alter table quiz.attempts add column if not exists size integer not null default 10;
create or replace function quiz.ok(score integer, size integer) returns boolean language sql immutable set search_path = ''
as $$ select score * 3 >= size * 2; $$; -- 3문제 중 2개, 10문제 중 7개 (game/stairs.js의 need와 같다)
create unique index if not exists one_open on quiz.attempts (user_id, stair) where closed is null;
create index if not exists by_user on quiz.attempts (user_id, stair, closed);
alter table quiz.topics enable row level security;
alter table quiz.stairs enable row level security;
alter table quiz.questions enable row level security;
alter table quiz.attempts enable row level security;
revoke all on all tables in schema quiz from public, anon, authenticated;

-- 오른 계단: 서버가 채점해 통과한 계단. 1~50계단은 로그인하지 않고도 오를 수 있어 이용자의 기록을 인정하지만 점수는 없다.
create or replace function quiz.top(u uuid) returns integer
language plpgsql stable set search_path = ''
as $$
declare
  passed integer := coalesce((select max(stair) from quiz.attempts where user_id = u and quiz.ok(score, size) and stair <= 1000), 0);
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
      select jsonb_agg(jsonb_build_object('text', q.text, 'cat', q.cat,
        'options', (select jsonb_agg(q.options -> (p.v)::integer order by p.k) from jsonb_array_elements_text(i.v -> 'p') with ordinality as p (v, k))) order by i.k)
      from jsonb_array_elements(a.items) with ordinality as i (v, k)
      join quiz.questions as q on q.stair = a.stair and q.slot = (i.v ->> 's')::integer))
  from quiz.stairs as s where s.stair = a.stair;
$$;

-- 이용자가 지금 있는 자리에 고른 답이 맞는지
create or replace function quiz.is_right(a quiz.attempts, item integer, pick integer) returns boolean
language sql stable set search_path = ''
as $$
  select item between 0 and 9 and pick between 0 and 3 and coalesce((select q.answer = (a.items -> item -> 'p' ->> pick)::integer from quiz.questions as q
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
  if n between t + 2 and 1000 or (n > 1000 and n % 10 > 1 and not exists (
    select 1 from quiz.attempts as x where x.user_id = u and x.stair = n - 1 and quiz.ok(x.score, x.size))) then return jsonb_build_object('state', 'locked', 'top', t); end if;
  select * into a from quiz.attempts as x where x.user_id = u and x.stair = n order by x.closed desc nulls first limit 1;
  if a.id is not null and a.closed is null then return quiz.sheet(a) || jsonb_build_object('state', 'open'); end if;
  if quiz.ok(a.score, a.size) then return jsonb_build_object('state', 'passed', 'top', t); end if;
  if cardinality(a.todo) > 0 then
    return quiz.sheet(a) || jsonb_build_object('state', 'review', 'right', a.score, 'a', a.picks, 'left', a.todo);
  end if;
  if (select count(*) from quiz.attempts as x where x.user_id = u and x.opened > now() - interval '1 hour') >= 240 then
    return jsonb_build_object('state', 'slow', 'top', t);
  end if;
  insert into quiz.attempts (user_id, stair, items, size)
  select u, n, jsonb_agg(jsonb_build_object('s', q.slot,
      -- q.slot을 넣어야 문제마다 다시 섞는다
      'p', (select jsonb_agg(k order by random()) from generate_series(0, 3) as k where q.slot is not null)) order by q.slot), count(*)
  from (
    select x.slot, s.size, row_number() over (order by random()) as pull
    from quiz.stairs as s join quiz.questions as x on x.stair = s.stair and x.live where s.stair = n
  ) as q
  where q.pull <= q.size
  having count(*) >= 2 -- 잠시 뺀 문제가 있으면 남은 문제만 낸다
  returning * into a;
  if a.id is null then return jsonb_build_object('state', 'none', 'top', t); end if;
  return quiz.sheet(a) || jsonb_build_object('state', 'open');
end $$;

-- 답을 모두 내고 채점받는다. 같은 도전을 다시 내면 처음 결과를 준다. why: 맞힌 문제의 해설 (틀린 문제는 null)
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
    if cardinality(picks) is distinct from a.size or exists (select 1 from unnest(picks) as p where p is null or p not between 0 and 3) then
      raise exception 'wrong number of picks' using errcode = '22023';
    end if;
    wrong := array(select k - 1 from generate_series(1, a.size) as k where not quiz.is_right(a, k - 1, picks[k]) order by k);
    update quiz.attempts as x set picks = submit_stair.picks, score = a.size - cardinality(wrong), todo = wrong,
      closed = clock_timestamp(), fair = clock_timestamp() - x.opened >= a.size * interval '1 second'
    where x.id = a.id returning x.* into a;
    perform quiz.rank(u);
  end if;
  return jsonb_build_object('state', 'done', 'n', a.stair, 'right', a.score, 'left', a.todo, 'a', a.picks, 'fair', a.fair, 'passed', quiz.ok(a.score, a.size),
    'why', (select jsonb_agg(case when (i.k - 1)::integer = any (a.todo) then null else q.why end order by i.k) from jsonb_array_elements(a.items) with ordinality as i (v, k)
      left join quiz.questions as q on q.stair = a.stair and q.slot = (i.v ->> 's')::integer),
    'at', floor(extract(epoch from a.closed) * 1000), 'more', exists (select 1 from quiz.stairs as s where s.stair = a.stair + 1));
end $$;

-- 오답 체크: 고른 답이 맞는지 알려 주고, 맞으면 해설도 준다.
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
  if a.todo = '{}' then return jsonb_build_object('state', 'gone'); end if; -- 이미 마쳤거나 문제가 바뀌었다
  good := quiz.is_right(a, item, pick);
  if good then update quiz.attempts as x set todo = array_remove(x.todo, item) where x.id = a.id; end if;
  return jsonb_build_object('state', 'done', 'good', good, 'why', case when good then
    (select q.why from quiz.questions as q where q.stair = a.stair and q.slot = (a.items -> item ->> 's')::integer) end);
end $$;

-- 내 도전 기록 [계단, 맞힌 수, 시각, 1 또는 2(순위에서 0점), 문제 수]
create or replace function public.my_attempts() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('top', quiz.top(quiz.me()), 'log', coalesce((
    select jsonb_agg(jsonb_build_array(a.stair, a.score, floor(extract(epoch from a.closed) * 1000), case when a.fair then 1 else 2 end, a.size) order by a.closed)
    from quiz.attempts as a where a.user_id = quiz.me() and a.closed is not null), '[]'));
$$;

-- 분야와 단계 목록 [{id, name, stages: [{name, stairs: [[계단, 난이도]]}]}]. 로그인하지 않아도 볼 수 있다.
create or replace function public.topics() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'stages', t.stages) order by t.id), '[]') from (
    select p.id, p.name, jsonb_agg(jsonb_build_object('name', g.era, 'stairs', g.stairs) order by g.stage) as stages
    from quiz.topics as p join (
      select stair / 10 as stage, min(era) as era, jsonb_agg(jsonb_build_array(stair, level) order by stair) as stairs
      from quiz.stairs where stair > 1000 group by stair / 10
    ) as g on g.stage / 100 = p.id
    group by p.id, p.name
  ) as t;
$$;

-- 지금 열린 마지막 계단. 로그인하지 않아도 볼 수 있다.
create or replace function public.last_stair() returns integer
language sql stable security definer set search_path = ''
as $$ select coalesce(max(stair), 0) from quiz.stairs where stair <= 1000; $$;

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
-- 분야별 점수. 전체 점수는 ranks에 있다.
create table if not exists quiz.scores (
  user_id uuid not null references public.ranks on delete cascade,
  topic integer not null references quiz.topics,
  top integer not null,
  score integer not null,
  once integer not null,
  tries integer not null,
  since timestamptz not null default now(),
  primary key (user_id, topic)
);
alter table quiz.scores enable row level security;
revoke all on quiz.scores from public, anon, authenticated;

-- 이용자의 기록에서는 별명, 캐릭터, 참가 여부만 가져오고 점수는 서버가 채점한 도전으로만 계산한다.
-- 점수: 통과한 계단마다 첫 도전 점수를 더한다. 계산법은 game/store.js의 totals와 같아야 한다. top: 서버 채점으로 통과한 계단 수
drop function if exists quiz.firsts(uuid);
create or replace function quiz.firsts(u uuid) returns table (stair integer, points integer, tries bigint, once boolean)
language sql stable set search_path = ''
as $$
  select f.stair, f.points, f.tries, f.once from (
    select distinct on (a.stair) a.stair, case when a.fair then a.score * 10 else 0 end as points,
      count(*) over (partition by a.stair) as tries, a.fair and quiz.ok(a.score, a.size) as once,
      bool_or(quiz.ok(a.score, a.size)) over (partition by a.stair) as passed
    from quiz.attempts as a where a.user_id = u and a.closed is not null
    order by a.stair, a.closed
  ) as f where f.passed;
$$;
-- top은 오른 계단 수로, 화면에 보여 주기만 한다(1~50계단은 휴대폰 기록도 인정). 순위는 서버가 채점한 점수로만 정한다.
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
    quiz.top(u), coalesce(sum(f.points), 0), count(*) filter (where f.once), coalesce(sum(f.tries), 0)
  from quiz.firsts(u) as f
  on conflict (user_id) do update set name = excluded.name, look = excluded.look, top = excluded.top,
    score = excluded.score, once = excluded.once, tries = excluded.tries,
    since = case when r.score = excluded.score then r.since else now() end;
  insert into quiz.scores as r (user_id, topic, top, score, once, tries)
  select u, g.topic, case when g.topic = 1 then quiz.top(u) else g.passed end, g.score, g.once, g.tries from (
    select 1 as topic, count(*) as passed, coalesce(sum(f.points), 0) as score, count(*) filter (where f.once) as once, coalesce(sum(f.tries), 0) as tries
    from quiz.firsts(u) as f where f.stair <= 1000
    union all
    select quiz.topic_of(f.stair), count(*), sum(f.points), count(*) filter (where f.once), sum(f.tries)
    from quiz.firsts(u) as f where f.stair > 1000 group by quiz.topic_of(f.stair)
  ) as g where g.topic > 1 or quiz.top(u) > 0
  on conflict (user_id, topic) do update set top = excluded.top, score = excluded.score, once = excluded.once, tries = excluded.tries,
    since = case when r.score = excluded.score then r.since else now() end;
exception when others then
  null; -- 순위를 계산하지 못해도 채점과 기록 저장은 막지 않는다.
end $$;

create or replace function public.rank_me() returns trigger
language plpgsql security definer set search_path = ''
as $$ begin perform quiz.rank(new.user_id); return new; end $$;
drop trigger if exists rank_me on public.records;
create trigger rank_me after insert or update on public.records for each row execute function public.rank_me();

-- 50위까지와 나, 내 바로 앞사람. 이용자 번호는 돌려주지 않는다. topic: 0 전체, 그 밖은 분야
drop function if exists public.leaderboard();
create or replace function public.leaderboard(topic integer default 0)
returns table (place bigint, name text, look jsonb, top integer, score integer, once integer, me boolean, people bigint)
language sql stable security definer set search_path = ''
as $$
  with r as (
    select user_id, name, look, top, score, once, tries, since from public.ranks where leaderboard.topic = 0 and not hidden
    union all
    select s.user_id, p.name, p.look, s.top, s.score, s.once, s.tries, s.since
    from quiz.scores as s join public.ranks as p on p.user_id = s.user_id and not p.hidden
    where leaderboard.topic > 0 and s.topic = leaderboard.topic
  ), b as (
    select r.*, rank() over (order by r.score desc, r.once desc, r.tries) as place,
      row_number() over (order by r.score desc, r.once desc, r.tries, r.since, r.user_id) as line,
      count(*) over () as people, r.user_id is not distinct from (select auth.uid()) as me
    from r
  )
  select b.place, b.name, b.look, b.top, b.score, b.once, b.me, b.people from b
  where b.line <= 50 or b.line between (select m.line - 1 from b as m where m.me) and (select m.line from b as m where m.me)
  order by b.line;
$$;

-- ---------- 운영자 현황판 ----------
-- 이 표에 든 계정만 현황을 볼 수 있다. 운영자를 정하는 SQL은 공개 저장소에 두지 않는다(docs/로그인_설정_안내.md).
create table if not exists quiz.admins (user_id uuid primary key references auth.users on delete cascade);
alter table quiz.admins enable row level security;
revoke all on quiz.admins from public, anon, authenticated;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from quiz.admins where user_id = (select auth.uid())); $$;

-- 문제를 등록한다. 다시 올리면 같은 자리의 문제를 고친다. 만드는 법: tools/make_questions.mjs
-- part: {topics: [[분야, 이름]], stairs: [[계단, 시대나 단계, 난이도, 문제 수, [[질문, 분야, 정답 번호, 보기 넷, 해설]]]]}
create or replace function quiz.load(part jsonb) returns integer
language plpgsql set search_path = '' as $$
declare
  one jsonb;
  n integer;
  old jsonb;
  total integer := 0;
begin
  insert into quiz.topics select (t ->> 0)::integer, t ->> 1 from jsonb_array_elements(part -> 'topics') as t on conflict (id) do update set name = excluded.name;
  for one in select * from jsonb_array_elements(part -> 'stairs') loop
    n := (one ->> 0)::integer;
    if jsonb_array_length(one -> 4) < (one ->> 3)::integer then raise exception '% 계단의 문제가 모자라요', n; end if;
    insert into quiz.stairs values (n, one ->> 1, one ->> 2, (one ->> 3)::integer)
      on conflict (stair) do update set era = excluded.era, level = excluded.level, size = excluded.size;
    select jsonb_agg(jsonb_build_array(text, options, answer) order by slot) into old from quiz.questions where stair = n;
    -- 문제가 바뀐 계단은 풀던 도전과 남은 오답 체크를 비운다. 이미 받은 점수는 그대로 남는다.
    if old is distinct from (select jsonb_agg(jsonb_build_array(x -> 0, jsonb_build_array(x -> 3, x -> 4, x -> 5, x -> 6), x -> 2) order by i) from jsonb_array_elements(one -> 4) with ordinality as q (x, i)) then
      delete from quiz.attempts where stair = n and closed is null;
      update quiz.attempts set todo = '{}' where stair = n and todo <> '{}';
    end if;
    delete from quiz.questions where stair = n and slot >= jsonb_array_length(one -> 4);
    insert into quiz.questions (stair, slot, text, cat, answer, options, why)
      select n, i - 1, x ->> 0, x ->> 1, (x ->> 2)::integer, jsonb_build_array(x -> 3, x -> 4, x -> 5, x -> 6), x ->> 7 from jsonb_array_elements(one -> 4) with ordinality as q (x, i)
      on conflict (stair, slot) do update set text = excluded.text, cat = excluded.cat, answer = excluded.answer, options = excluded.options, why = excluded.why;
    total := total + jsonb_array_length(one -> 4);
  end loop;
  return total;
end $$;
-- 운영자가 게임의 운영 현황 화면에서 문제 파일을 올릴 때 쓴다.
create or replace function public.load_questions(part jsonb) returns integer
language plpgsql security definer set search_path = '' as $$ begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return quiz.load(part);
end $$;

-- 명예의 전당: 1,000계단에 오른 랭킹 참가자를 오른 차례대로
create or replace function public.hall() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', h.name, 'look', h.look, 'at', floor(extract(epoch from h.at) * 1000)) order by h.at), '[]') from (
    select r.name, r.look, min(a.closed) as at from public.ranks as r join quiz.attempts as a on a.user_id = r.user_id
    where not r.hidden and a.stair = 1000 and quiz.ok(a.score, a.size) group by r.user_id order by at limit 100
  ) as h;
$$;

-- 이메일, 이름, 이용자 번호, 고른 답은 돌려주지 않는다. 날짜는 한국 시간.
create or replace function public.dashboard() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if not public.is_admin() then return null; end if;
  return (
    with u as (
      select a.id, (a.created_at at time zone 'Asia/Seoul')::date as day, a.created_at, a.last_sign_in_at,
        nullif(btrim(left(r.data #>> '{me,n}', 12)), '') as name, k.user_id is not null as ranked, r.updated_at
      from auth.users as a left join public.records as r on r.user_id = a.id left join public.ranks as k on k.user_id = a.id
    ), t as (
      select x.user_id, x.stair, x.score, quiz.ok(x.score, x.size) as ok, x.fair, x.closed, (x.closed at time zone 'Asia/Seoul')::date as day
      from quiz.attempts as x where x.closed is not null
    )
    select jsonb_build_object(
      'users', (select count(*) from u),
      'joined', (select count(*) from u where day = today),
      'week', (select count(*) from u where day > today - 7),
      'ranked', (select count(*) from u where ranked),
      'players', (select count(distinct user_id) from t),
      'active', (select count(distinct user_id) from t where day = today),
      'tries', (select count(*) from t),
      'triesToday', (select count(*) from t where day = today),
      'passed', (select count(*) from t where ok),
      'fast', (select count(*) from t where not fair),
      'days', (select jsonb_agg(jsonb_build_array(d::date, (select count(*) from u where u.day = d::date), (select count(distinct t.user_id) from t where t.day = d::date),
        (select count(*) from t where t.day = d::date)) order by d desc) from generate_series(today - 13, today, interval '1 day') as d),
      'topics', (select coalesce(jsonb_agg(jsonb_build_array(p.name, g.people, g.tries, g.passed) order by p.id), '[]') from (
        select quiz.topic_of(stair) as topic, count(distinct user_id) as people, count(*) as tries, count(*) filter (where ok) as passed from t group by 1
      ) as g join quiz.topics as p on p.id = g.topic),
      'people', (select coalesce(jsonb_agg(jsonb_build_object('name', l.name, 'joined', l.created_at, 'login', l.last_sign_in_at, 'saved', l.updated_at, 'ranked', l.ranked,
          'tries', (select count(*) from t where t.user_id = l.id), 'stairs', (select count(distinct t.stair) from t where t.user_id = l.id and t.ok))
          order by l.created_at desc), '[]') from (select * from u order by created_at desc limit 50) as l),
      'log', (select coalesce(jsonb_agg(jsonb_build_object('at', l.closed, 'name', u.name, 'stair', l.stair, 'era', s.era, 'level', s.level, 'score', l.score * 10, 'fair', l.fair)
          order by l.closed desc), '[]') from (select * from t order by closed desc limit 50) as l join u on u.id = l.user_id join quiz.stairs as s on s.stair = l.stair)
    )
  );
end; $$;

revoke all on all functions in schema quiz from public, anon, authenticated;
revoke all on function public.rank_me(), public.start_stair(integer), public.submit_stair(uuid, integer[]),
  public.check_answer(uuid, integer, integer), public.my_attempts(), public.last_stair(), public.topics(), public.leaderboard(integer),
  public.is_admin(), public.dashboard(), public.load_questions(jsonb), public.hall() from public, anon, authenticated;
grant execute on function public.start_stair(integer), public.submit_stair(uuid, integer[]),
  public.check_answer(uuid, integer, integer), public.my_attempts(), public.is_admin(), public.dashboard(), public.load_questions(jsonb) to authenticated;
grant execute on function public.last_stair(), public.topics(), public.leaderboard(integer), public.hall() to anon, authenticated;

-- 시범 운영 때 휴대폰 기록으로 계산한 순위를 서버 채점 기록으로 다시 계산한다.
select count(quiz.rank(user_id)) as "다시 계산한 사람" from public.records;
