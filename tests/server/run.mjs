// 서버 채점 검사. 빈 시험용 PostgreSQL이 필요하다: PGHOST=… PGPORT=… PGUSER=postgres npm run test:server
// 실제 Supabase에는 실행하지 않는다(이용자 표를 비운다).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { STAIRS } from '../../game/stairs.js';
import { fresh, totals } from '../../game/store.js';

if (/supabase/.test(process.env.PGHOST ?? 'supabase')) throw new Error('PGHOST에 시험용 데이터베이스를 적어 주세요.');
const psql = (input) => execFileSync('psql', ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1'], { input, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const here = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
if (psql("select to_regclass('auth.users') is null") === 't') psql(here('stub.sql'));
const setup = () => { psql(here('../../supabase/setup.sql')); psql(execFileSync('node', ['tools/make_questions.mjs']).toString()); };
setup();
psql('truncate auth.users cascade');

const id = (i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
const as = (u, sql) => psql(`set role ${u ? 'authenticated' : 'anon'}; set request.uid = '${u ?? ''}'; ${sql}`);
const json = (u, sql) => JSON.parse(as(u, `select ${sql}`));
const start = (u, n) => json(u, `public.start_stair(${n})`);
const submit = (u, a, picks) => json(u, `public.submit_stair('${a}', '{${picks}}')`);
const check = (u, a, item, pick) => json(u, `public.check_answer('${a}', ${item}, ${pick})`);
const denied = (u, sql) => assert.throws(() => as(u, sql), /permission denied|row-level security|login required/, sql);
const user = (i, me = {}) => {
  const s = fresh(); Object.assign(s.me, { n: `사람${i}`, c: 'w', rank: 1 }, me);
  psql(`insert into auth.users values ('${id(i)}')`); as(id(i), `insert into public.records (data) values ($j$${JSON.stringify(s)}$j$)`);
  return id(i);
};
const put = (u, patch) => { const s = fresh(); Object.assign(s.me, { n: '사람', c: 'w', rank: 1 }, patch.me); as(u, `update public.records set data = $j$${JSON.stringify({ ...s, ...patch, me: s.me })}$j$`); };
const answers = new Map(STAIRS.flatMap((s) => s.quiz).map((q) => [q.text, q.options[q.answer]]));
/** 앞에서부터 right개만 맞힌 답 */
const picksFor = (sheet, right) => sheet.items.map((q, i) => { const k = q.options.indexOf(answers.get(q.text)); return i < right ? k : (k + 1) % 4; });
const age = (a, s = 60) => psql(`update quiz.attempts set opened = opened - interval '${s} seconds' where id = '${a}'`);
const play = (u, n, right) => { const s = start(u, n); assert.equal(s.state, 'open', JSON.stringify(s)); age(s.id); return { s, r: submit(u, s.id, picksFor(s, right)) }; };
const review = (u, s, left) => { for (const i of left) assert.equal(check(u, s.id, i, s.items[i].options.indexOf(answers.get(s.items[i].text))).good, true); };
const rank = (u) => json(null, `coalesce((select json_agg(l) from public.leaderboard() as l), '[]')`) && psql(`select top || ',' || score || ',' || once || ',' || tries from public.ranks where user_id = '${u}'`);
const step = (name) => console.log('확인', name);

// 권한
const A = user(1); const B = user(2);
for (const t of ['quiz.questions', 'quiz.attempts', 'quiz.stairs', 'public.ranks']) for (const u of [null, A]) denied(u, `select * from ${t}`);
for (const f of ["quiz.top(gen_random_uuid())", 'quiz.me()', "quiz.rank(gen_random_uuid())"]) denied(A, `select ${f}`);
for (const f of ['start_stair(1)', "submit_stair(gen_random_uuid(), '{0}')", 'check_answer(gen_random_uuid(), 0, 0)', 'my_attempts()']) denied(null, `select public.${f}`);
assert.throws(() => psql("set role authenticated; set request.uid = ''; select public.start_stair(1)"), /login required/);
denied(A, `update public.ranks set score = 99999`); denied(A, `insert into quiz.attempts (user_id, stair, items) values ('${A}', 1, '[]')`);
assert.equal(as(null, 'select public.last_stair()'), '50');
step('정답과 기록 표를 밖에서 읽거나 쓸 수 없다');

// 시작
const s1 = start(A, 1);
assert.equal(s1.items.length, 10); assert.equal(s1.items.filter((q) => q.work).length, 3);
assert.ok(!/answer|"p"|"s"/.test(JSON.stringify(s1)));
assert.deepEqual(s1.items.map((q) => q.text), STAIRS[0].quiz.map((q) => q.text));
assert.deepEqual(start(A, 1), s1);
const orders = new Set(s1.items.map((q) => { const o = STAIRS[0].quiz.find((x) => x.text === q.text).options; return q.options.map((x) => o.indexOf(x)).join(''); }));
assert.ok(orders.size > 3, '문제마다 보기를 따로 섞는다');
assert.deepEqual([start(A, 2).state, start(A, 0).state, start(A, 51).state, start(A, -1).state], ['locked', 'none', 'none', 'none']);
step('정답 없이 문제를 주고, 다시 시작해도 같은 문제이며, 건너뛸 수 없다');

// 제출
for (const bad of ['0', '0,0,0,0,0,0,0,0,0,9', '0,0,0,0,0,0,0,0,0,NULL', '']) assert.throws(() => submit(A, s1.id, bad), /ten picks/);
assert.equal(submit(B, s1.id, picksFor(s1, 10)).state, 'gone'); assert.equal(check(A, s1.id, 0, 0).state, 'gone');
age(s1.id);
const r1 = submit(A, s1.id, picksFor(s1, 6));
assert.deepEqual([r1.right, r1.left, r1.fair, r1.more], [6, [6, 7, 8, 9], true, true]);
assert.deepEqual(submit(A, s1.id, picksFor(s1, 10)), r1);
step('남의 도전은 낼 수 없고, 다시 내도 처음 결과가 남는다');

// 오답 체크와 재도전
const again = start(A, 1);
assert.deepEqual([again.state, again.left, again.a, again.right], ['review', [6, 7, 8, 9], picksFor(s1, 6), 6]);
assert.equal(check(A, s1.id, 6, picksFor(s1, 6)[6]).good, false); assert.equal(check(B, s1.id, 6, 0).state, 'gone');
for (const [i, p] of [[99, 0], [-1, 0], [6, 9], [6, -9]]) assert.equal(check(A, s1.id, i, p).good, false);
assert.equal(start(A, 1).left.length, 4);
review(A, s1, r1.left);
play(A, 1, 10);
assert.equal(start(A, 1).state, 'passed'); assert.equal(rank(A), '1,60,0,2');
step('오답 체크를 마쳐야 재도전하고, 점수는 첫 도전으로 센다');

// 기록을 고쳐서 보내기
put(A, { climb: { top: 999 }, log: Array.from({ length: 50 }, (_, i) => [i + 1, 10, i, 1]) });
assert.equal(rank(A), '1,60,0,2'); assert.equal(json(A, 'public.my_attempts()').top, 50); assert.equal(start(A, 52).state, 'none');
for (const top of ['"x"', '-5', '1e99', 'null', '{}']) { as(A, `update public.records set data = jsonb_set(data, '{climb,top}', '${top}')`); assert.equal(json(A, 'public.my_attempts()').top, 1); }
put(A, { me: { n: '가'.repeat(50), o: Array(500).fill(1) } });
assert.equal(psql(`select concat(length(name), look ->> 'o' is null) from public.ranks where user_id = '${A}'`), '12t');
step('기록을 고쳐서 보내도 점수와 순위가 바뀌지 않는다');

// 순식간에 풀기
const f = start(B, 1); const fr = submit(B, f.id, picksFor(f, 10));
assert.equal(fr.fair, false); assert.equal(rank(B), '1,0,0,1');
const f2 = start(B, 2); submit(B, f2.id, picksFor(f2, 0)); review(B, f2, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]); play(B, 2, 10); assert.equal(rank(B), '2,0,0,3');
step('10초 안에 낸 답은 0점이고, 그 뒤에 다시 풀어도 첫 점수로 남는다');

// 앱의 점수 계산과 같은지
const C = user(3);
for (let n = 1; n <= 4; n++) { const x = play(C, n, [8, 5, 7, 10][n - 1]); if (x.r.right < 7) { review(C, x.s, x.r.left); play(C, n, 9); } }
const mine = json(C, 'public.my_attempts()'); const t = totals({ ...fresh(), climb: { top: mine.top }, log: mine.log }, true);
assert.equal(rank(C), `4,${t.score},${t.once},${t.tries}`); assert.deepEqual([t.score, t.once, t.tries], [300, 3, 5]);
step('앱과 서버의 점수가 같다');

// 너무 잦은 도전, 동시 시작
psql(`insert into quiz.attempts (user_id, stair, items, closed, score, todo, picks, fair) select '${C}', 5, '[]', now() - interval '1 minute', 1, '{}', '{}', true from generate_series(1, 30)`);
assert.equal(start(C, 5).state, 'slow');
step('한 시간에 30번까지만 새로 도전한다');

// 문제 은행: 10개보다 많으면 7개와 3개를 뽑는다
psql("insert into quiz.questions select 1, slot + 100, text || ' (다른 문제)', work, options, answer from quiz.questions where stair = 1");
const pulled = [4, 5, 6].map((i) => start(user(i), 1).items);
for (const q of pulled) assert.deepEqual([q.length, q.filter((x) => x.work).length, new Set(q.map((x) => x.text)).size], [10, 3, 10]);
assert.ok(new Set(pulled.map((q) => q.map((x) => x.text).join())).size > 1);
psql('update quiz.questions set live = false where slot = 0 and stair = 2; delete from quiz.questions where slot >= 100');
step('문제가 많으면 무작위로 낸다');

// 순위 공개와 빠지기
const board = (u) => json(u, "coalesce((select json_agg(l) from public.leaderboard() as l), '[]')");
assert.ok(!board(null).some((r) => r.me)); assert.equal(board(C).filter((r) => r.me).length, 1);
assert.deepEqual(Object.keys(board(null)[0]), ['place', 'name', 'look', 'top', 'score', 'once', 'me', 'people']);
put(C, { me: { rank: 0 } }); assert.ok(!board(C).some((r) => r.me)); put(C, {}); assert.equal(rank(C), '4,300,3,5');
psql(`update public.ranks set hidden = true where user_id = '${C}'`); put(C, { me: { rank: 0 } }); put(C, {}); assert.ok(!board(C).some((r) => r.me));
const before = rank(A); setup(); assert.equal(rank(A), before); assert.equal(psql("select live from quiz.questions where stair = 2 and slot = 0"), 'f');
as(C, 'select public.delete_me()'); assert.equal(psql(`select count(*) from quiz.attempts where user_id = '${C}'`), '0');
psql('update quiz.questions set live = true; truncate auth.users cascade');
step('참가한 사람만 순위에 나오고, 설정을 다시 실행해도 기록이 남으며, 탈퇴하면 지워진다');
console.log('SERVER OK');
