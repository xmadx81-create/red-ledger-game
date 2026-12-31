// 서버 채점 검사. 빈 시험용 PostgreSQL이 필요하다: PGHOST=… PGPORT=… PGUSER=postgres npm run test:server
// 실제 Supabase에는 실행하지 않는다(이용자 표를 비운다).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { STAIRS } from '../../game/stairs.js';
import { pack, stagesOf } from '../../tools/questions.mjs';
import * as topic from './topic.mjs';
import { fresh, totals } from '../../game/store.js';

if (/supabase/.test(process.env.PGHOST ?? 'supabase')) throw new Error('PGHOST에 시험용 데이터베이스를 적어 주세요.');
const psql = (input) => execFileSync('psql', ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1'], { input, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const here = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
if (psql("select to_regclass('auth.users') is null") === 't') psql(here('stub.sql'));
// 1~50은 게임 파일의 문제, 51~100과 1000은 가짜 문제
const fake = (n, size) => ({ n, era: '시험', level: '쉬움', quiz: Array.from({ length: size }, (_, i) => ({ cat: '스포츠', text: `${n}계단 시험 ${i}?`, options: ['맞음', '틀림가', '틀림나', '틀림다'], answer: 0, why: `해설 ${n}-${i}` })) });
const stairs = [...STAIRS.map((s, i) => ({ n: i + 1, ...s })), ...Array.from({ length: 50 }, (_, i) => fake(51 + i, i === 49 ? 10 : 3)), fake(999, 3), fake(1000, 10), ...stagesOf(topic)];
const sheetOf = (list) => `$quiz$${JSON.stringify(pack(list, [topic.TOPIC]))}$quiz$::jsonb`;
const setup = () => { psql(here('../../supabase/setup.sql')); psql(`select quiz.load(${sheetOf(stairs)})`); };
psql('drop schema if exists quiz cascade'); // 앞서 멈춘 검사가 남긴 것을 비운다
setup();
psql('truncate auth.users cascade');

const id = (i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
const as = (u, sql) => psql(`set role ${u ? 'authenticated' : 'anon'}; set request.uid = '${u ?? ''}'; ${sql}`);
const json = (u, sql) => JSON.parse(as(u, `select ${sql}`));
const start = (u, n) => json(u, `public.start_stair(${n})`);
const submit = (u, a, picks) => json(u, `public.submit_stair('${a}', '{${picks}}')`);
const check = (u, a, item, pick) => json(u, `public.check_answer('${a}', ${item}, ${pick})`);
const denied = (u, sql) => assert.throws(() => as(u, sql), /permission denied|row-level security|login required|admin only/, sql);
const user = (i, me = {}) => {
  const s = fresh(); Object.assign(s.me, { n: `사람${i}`, c: 'w', rank: 1 }, me);
  psql(`insert into auth.users values ('${id(i)}')`); as(id(i), `insert into public.records (data) values ($j$${JSON.stringify(s)}$j$)`);
  return id(i);
};
const put = (u, patch) => { const s = fresh(); Object.assign(s.me, { n: '사람', c: 'w', rank: 1 }, patch.me); as(u, `update public.records set data = $j$${JSON.stringify({ ...s, ...patch, me: s.me })}$j$`); };
const answers = new Map(stairs.flatMap((x) => x.quiz).map((q) => [q.text, q.options[q.answer]]));
/** 앞에서부터 right개만 맞힌 답 */
const picksFor = (sheet, right) => (sheet.items ?? assert.fail(JSON.stringify(sheet))).map((q, i) => { const k = q.options.indexOf(answers.get(q.text)); return i < right ? k : (k + 1) % 4; });
const age = (a, s = 60) => psql(`update quiz.attempts set opened = opened - interval '${s} seconds' where id = '${a}'`);
const play = (u, n, right) => { const s = start(u, n); assert.equal(s.state, 'open', JSON.stringify(s)); age(s.id); return { s, r: submit(u, s.id, picksFor(s, right)) }; };
const review = (u, s, left) => { for (const i of left) assert.equal(check(u, s.id, i, s.items[i].options.indexOf(answers.get(s.items[i].text))).good, true); };
const rank = (u) => json(null, `coalesce((select json_agg(l) from public.leaderboard() as l), '[]')`) && psql(`select top || ',' || score || ',' || once || ',' || tries from public.ranks where user_id = '${u}'`);
const step = (name) => console.log('확인', name);

// 권한
const A = user(1); const B = user(2);
for (const t of ['quiz.questions', 'quiz.attempts', 'quiz.stairs', 'quiz.topics', 'quiz.scores', 'quiz.admins', 'public.ranks']) for (const u of [null, A]) denied(u, `select * from ${t}`);
for (const f of ["quiz.top(gen_random_uuid())", 'quiz.me()', "quiz.rank(gen_random_uuid())", "quiz.load('{}')", "public.load_questions('{}')"]) denied(A, `select ${f}`);
for (const f of ['start_stair(1)', "submit_stair(gen_random_uuid(), '{0}')", 'check_answer(gen_random_uuid(), 0, 0)', 'my_attempts()']) denied(null, `select public.${f}`);
assert.throws(() => psql("set role authenticated; set request.uid = ''; select public.start_stair(1)"), /login required/);
denied(A, `update public.ranks set score = 99999`); denied(A, `insert into quiz.attempts (user_id, stair, items) values ('${A}', 1, '[]')`);
assert.equal(as(null, 'select public.last_stair()'), '1000');
step('정답과 기록 표를 밖에서 읽거나 쓸 수 없다');

// 시작
const s1 = start(A, 1);
assert.equal(s1.items.length, 3); assert.deepEqual(s1.items.map((q) => q.cat), STAIRS[0].quiz.map((q) => q.cat));
assert.ok(!/answer|why|"p"|"s"/.test(JSON.stringify(s1)));
assert.deepEqual(s1.items.map((q) => q.text), STAIRS[0].quiz.map((q) => q.text));
assert.deepEqual(start(A, 1), s1);
const orders = new Set([1, 2, 3, 4].map((i) => start(user(20 + i), 1).items[0].options.join()));
assert.ok(orders.size > 1, '도전마다 보기를 따로 섞는다');
assert.deepEqual([start(A, 2).state, start(A, 0).state, start(A, 101).state, start(A, -1).state], ['locked', 'none', 'none', 'none']);
step('정답 없이 문제를 주고, 다시 시작해도 같은 문제이며, 건너뛸 수 없다');

// 제출
for (const bad of ['0', '0,0,9', '0,0,NULL', '0,0,0,0', '']) assert.throws(() => submit(A, s1.id, bad), /wrong number/);
assert.equal(submit(B, s1.id, picksFor(s1, 3)).state, 'gone'); assert.equal(check(A, s1.id, 0, 0).state, 'gone');
age(s1.id);
const r1 = submit(A, s1.id, picksFor(s1, 1));
assert.deepEqual([r1.right, r1.left, r1.fair, r1.more, r1.passed, r1.why], [1, [1, 2], true, true, false, [STAIRS[0].quiz[0].why, null, null]]);
assert.deepEqual(submit(A, s1.id, picksFor(s1, 3)), r1);
step('남의 도전은 낼 수 없고, 다시 내도 처음 결과가 남는다');

// 오답 체크와 재도전
const again = start(A, 1);
assert.deepEqual([again.state, again.left, again.a, again.right], ['review', [1, 2], picksFor(s1, 1), 1]);
assert.deepEqual(check(A, s1.id, 1, picksFor(s1, 1)[1]), { state: 'done', good: false, why: null }); assert.equal(check(B, s1.id, 1, 0).state, 'gone');
for (const [i, p] of [[99, 0], [-1, 0], [1, 9], [1, -9]]) assert.equal(check(A, s1.id, i, p).good, false);
assert.equal(start(A, 1).left.length, 2);
assert.equal(check(A, s1.id, 1, picksFor(s1, 3)[1]).why, STAIRS[0].quiz[1].why);
review(A, s1, [2]);
play(A, 1, 3);
assert.equal(start(A, 1).state, 'passed'); assert.equal(rank(A), '1,10,0,2');
step('오답 체크를 마쳐야 재도전하고, 점수는 첫 도전으로 센다');

// 기록을 고쳐서 보내기
put(A, { climb: { top: 999 }, log: Array.from({ length: 50 }, (_, i) => [i + 1, 10, i, 1]) });
assert.equal(rank(A), '50,10,0,2'); assert.equal(json(A, 'public.my_attempts()').top, 50); assert.equal(start(A, 52).state, 'locked');
for (const top of ['"x"', '-5', '1e99', 'null', '{}']) { as(A, `update public.records set data = jsonb_set(data, '{climb,top}', '${top}')`); assert.equal(json(A, 'public.my_attempts()').top, 1); }
put(A, { me: { n: '가'.repeat(50), o: Array(500).fill(1) } });
assert.equal(psql(`select concat(length(name), look ->> 'o' is null) from public.ranks where user_id = '${A}'`), '12t');
step('기록을 고쳐서 보내도 점수와 순위가 바뀌지 않는다');

// 순식간에 풀기
const f = start(B, 1); const fr = submit(B, f.id, picksFor(f, 3));
assert.equal(fr.fair, false); assert.equal(rank(B), '1,0,0,1');
const f2 = start(B, 2); submit(B, f2.id, picksFor(f2, 0)); review(B, f2, [0, 1, 2]); play(B, 2, 3); assert.equal(rank(B), '2,0,0,3');
step('문제마다 1초도 안 되어 낸 답은 0점이고, 그 뒤에 다시 풀어도 첫 점수로 남는다');

// 앱의 점수 계산과 같은지
const C = user(3);
for (let n = 1; n <= 4; n++) { const x = play(C, n, [3, 1, 2, 3][n - 1]); if (!x.r.passed) { review(C, x.s, x.r.left); play(C, n, 3); } }
const mine = json(C, 'public.my_attempts()'); const t = totals({ ...fresh(), climb: { top: mine.top }, log: mine.log }, true);
assert.equal(rank(C), `4,${t.score},${t.once},${t.tries}`); assert.deepEqual([t.score, t.once, t.tries], [90, 3, 5]);
step('앱과 서버의 점수가 같다');

// 너무 잦은 도전, 동시 시작
psql(`insert into quiz.attempts (user_id, stair, items, closed, score, todo, picks, fair) select '${C}', 5, '[]', now() - interval '1 minute', 1, '{}', '{}', true from generate_series(1, 240)`);
assert.equal(start(C, 5).state, 'slow');
step('한 시간에 240번까지만 새로 도전한다');

// 문제 은행: 3개보다 많으면 3개를 뽑는다
psql("insert into quiz.questions (stair, slot, text, options, answer) select 1, slot + 100, text || ' (다른 문제)', options, answer from quiz.questions where stair = 1");
const pulled = [4, 5, 6].map((i) => start(user(i), 1).items);
for (const q of pulled) assert.deepEqual([q.length, new Set(q.map((x) => x.text)).size], [3, 3]);
assert.ok(new Set(pulled.map((q) => q.map((x) => x.text).join())).size > 1);
psql('update quiz.questions set live = false where slot = 0 and stair = 2; delete from quiz.questions where slot >= 100');
assert.equal(start(C, 1).state, 'passed'); play(user(12), 1, 3); assert.equal(start(id(12), 2).items.length, 2); // 한 문제를 빼도 계단은 막히지 않는다
step('문제가 많으면 무작위로 내고, 뺀 문제가 있으면 남은 것만 낸다');

// 분야: 단계는 골라서 시작하고, 난이도는 차례로 오른다. 점수는 분야별로도 센다
assert.deepEqual(json(null, 'public.topics()').map((t) => [t.id, t.name, t.stages.map((g) => [g.name, g.stairs.length])]), [[9, '시험 분야', [['시험 1단계', 3], ['시험 2단계', 3]]]]);
const D = user(7);
assert.deepEqual([start(D, 9022).state, start(D, 9012).state, start(D, 9031).state, start(D, 1001).state], ['locked', 'locked', 'none', 'none']);
play(D, 9021, 8); const d2 = play(D, 9022, 4); assert.equal(start(D, 9023).state, 'locked'); review(D, d2.s, d2.r.left); play(D, 9022, 9);
assert.equal(d2.r.more, true); assert.equal(play(D, 9023, 7).r.more, false); play(D, 1, 3);
assert.equal(json(D, 'public.my_attempts()').top, 1); assert.equal(as(null, 'select public.last_stair()'), '1000');
const place = (topic) => json(D, `(select json_agg(l) from public.leaderboard(${topic}) as l)`)?.find((x) => x.me);
assert.deepEqual([0, 1, 9].map((x) => { const p = place(x); return [p.top, p.score, p.once]; }), [[1, 220, 3], [1, 30, 1], [3, 190, 2]]);
assert.equal(json(D, `(select json_agg(l) from public.leaderboard(9) as l)`).length, 1);
step('분야별로 오르고 순위를 따로 센다');

// 운영자 현황판
assert.throws(() => as(null, 'select public.dashboard()')); assert.throws(() => as(null, 'select public.is_admin()'));
assert.equal(as(D, 'select public.is_admin()'), 'f'); assert.equal(as(D, 'select public.dashboard() is null'), 't');
psql(`insert into quiz.admins values ('${D}')`); assert.equal(as(D, 'select public.is_admin()'), 't'); assert.equal(as(A, 'select public.is_admin()'), 'f');
const view = json(D, 'public.dashboard()');
assert.equal(view.users, Number(psql('select count(*) from auth.users'))); assert.equal(view.tries, Number(psql('select count(*) from quiz.attempts where closed is not null')));
assert.equal(view.days.length, 14); assert.equal(view.days[0][3], view.triesToday); assert.equal(view.log.length, Math.min(50, view.tries)); assert.equal(view.people.length, Math.min(50, view.users));
assert.equal(new RegExp(`${A}|${D}|@`).test(JSON.stringify(view)), false);
psql(`delete from quiz.admins`);
step('운영자로 정한 계정만 현황을 보고, 이메일과 이용자 번호는 나오지 않는다');

// 오른 계단과 점수: 휴대폰으로 오른 계단은 계단 수로만 보이고 순위에는 쓰이지 않는다
const F = user(9); put(F, { climb: { top: 9 } }); const G = user(10);
play(G, 1, 2);
const seen = (u, topic) => { const x = json(u, `(select json_agg(l) from public.leaderboard(${topic}) as l)`).find((r) => r.me); return [x.top, x.score]; };
assert.deepEqual([seen(F, 0), seen(F, 1), seen(G, 0)], [[9, 0], [9, 0], [1, 20]]);
play(F, 9021, 8); assert.deepEqual([seen(F, 0), seen(F, 1), seen(F, 9)], [[9, 80], [9, 0], [1, 80]]);
step('랭킹의 계단 수는 실제로 오른 계단이고, 점수는 서버가 채점한 것만 센다');

// 한 계단이 열 문제이던 때의 기록: 통과와 점수는 그대로이고, 못 넘긴 5개가 새 기준으로 통과가 되지 않는다
const H = user(11);
psql('update quiz.questions set live = true');
psql(`insert into quiz.attempts (user_id, stair, items, closed, score, todo, picks, fair) values ('${H}', 1, '[]', now(), 8, '{}', '{}', true), ('${H}', 2, '[]', now(), 5, '{}', '{}', true)`);
assert.deepEqual([start(H, 1).state, start(H, 2).state, json(H, 'public.my_attempts()').top, json(H, 'public.my_attempts()').log[0][4]], ['passed', 'open', 1, 10]);
put(H, {}); assert.equal(rank(H), '1,80,1,1');
// 보스 퀴즈는 열 문제 중 일곱, 명예의 전당은 1000계단을 넘은 참가자만
psql(`insert into quiz.attempts (user_id, stair, items, closed, score, todo, picks, fair, size) values ('${H}', 99, '[]', now(), 3, '{}', '{}', true, 3)`);
const boss = play(H, 100, 6); assert.deepEqual([boss.s.items.length, boss.r.passed], [10, false]); review(H, boss.s, boss.r.left); assert.equal(play(H, 100, 7).r.passed, true);
assert.deepEqual(json(null, 'public.hall()'), []);
psql(`insert into quiz.attempts (user_id, stair, items, closed, score, todo, picks, fair) values ('${H}', 999, '[]', now(), 7, '{}', '{}', true)`); play(H, 1000, 9);
assert.deepEqual(json(null, 'public.hall()').map((x) => [x.name, Object.keys(x).sort().join()]), [['사람', 'at,look,name']]);
step('예전 기록을 지키고, 보스 퀴즈와 명예의 전당이 맞게 움직인다');

// 문제 올리기: 운영자만 할 수 있다
psql(`insert into quiz.admins values ('${H}')`);
assert.equal(as(H, `select public.load_questions(${sheetOf([fake(1000, 10)])})`), '10'); assert.throws(() => as(A, `select public.load_questions(${sheetOf([fake(1000, 10)])})`), /admin only/);
assert.throws(() => psql(`select quiz.load(${sheetOf([fake(1000, 9)])})`), /모자라요/); psql('delete from quiz.admins');
step('운영자만 문제를 올린다');

// 문제를 바꾸면 풀던 도전은 사라지고, 받은 점수는 남는다
psql('update quiz.questions set live = true');
const E = user(8);
play(E, 1, 3); const e2 = play(E, 2, 1); const e9 = start(E, 9021); const kept = rank(E);
psql("update quiz.questions set text = text || '(옛 문제)' where stair in (2, 9021)"); setup();
assert.equal(submit(E, e9.id, picksFor(e9, 10)).state, 'gone'); assert.equal(check(E, e2.s.id, 0, 0).state, 'gone');
assert.equal(start(E, 2).state, 'open'); assert.equal(rank(E), kept);
psql('update quiz.questions set live = false where slot = 0 and stair = 2');
step('문제를 바꿔도 받은 점수는 남고, 풀던 도전만 새로 시작한다');

// 순위 공개와 빠지기
const board = (u) => json(u, "coalesce((select json_agg(l) from public.leaderboard() as l), '[]')");
assert.ok(!board(null).some((r) => r.me)); assert.equal(board(C).filter((r) => r.me).length, 1);
assert.deepEqual(Object.keys(board(null)[0]), ['place', 'name', 'look', 'top', 'score', 'once', 'me', 'people']);
put(C, { me: { rank: 0 } }); assert.ok(!board(C).some((r) => r.me)); put(C, {}); assert.equal(rank(C), '4,90,3,5');
psql(`update public.ranks set hidden = true where user_id = '${C}'`); put(C, { me: { rank: 0 } }); put(C, {}); assert.ok(!board(C).some((r) => r.me));
const before = rank(A); setup(); assert.equal(rank(A), before); assert.equal(psql("select live from quiz.questions where stair = 2 and slot = 0"), 'f');
as(C, 'select public.delete_me()'); assert.equal(psql(`select count(*) from quiz.attempts where user_id = '${C}'`), '0');
psql('update quiz.questions set live = true; truncate auth.users cascade');
step('참가한 사람만 순위에 나오고, 설정을 다시 실행해도 기록이 남으며, 탈퇴하면 지워진다');
console.log('SERVER OK');
