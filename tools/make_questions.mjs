// 문제를 서버에 등록할 SQL을 만든다: node tools/make_questions.mjs [문제 파일…] > 등록.sql
// 문제 파일은 두 가지다.
// 1) game/stairs.js처럼 STAIRS를 내보내는 한국사 계단. FIRST로 첫 계단 번호를 정할 수 있다(없으면 1).
// 2) TOPIC = { id, name }과 STAGES = [{ stage, name, easy, normal, hard }]를 내보내는 분야. 한 줄 형식은 질문 | 정답 | 오답 | 오답 | 오답
// game/stairs.js가 아닌 문제 파일은 정답이 들어 있으므로 비공개 저장소에만 둔다.
import { pathToFileURL } from 'node:url';
import { check, fail, rowsOf } from './questions.mjs';

const files = process.argv.slice(2);
const modules = await Promise.all((files.length ? files : ['game/stairs.js']).map((f) => import(pathToFileURL(f))));
const rows = check(modules.flatMap(rowsOf));
const quote = (text) => (text.includes('$quiz$') ? fail('쓸 수 없는 글자: $quiz$') : `$quiz$${text}$quiz$`);

console.log(`-- 문제 등록 (${new Set(rows.map((r) => r.stair)).size}계단, ${rows.length}문제). 다시 실행하면 같은 자리의 문제를 고친다.
${modules.filter((m) => m.TOPIC).map(({ TOPIC }) => `insert into quiz.topics values (${TOPIC.id}, ${quote(TOPIC.name)}) on conflict (id) do update set name = excluded.name;\n`).join('')}with q as materialized (
  select * from jsonb_to_recordset(${quote(`[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]`)})
    as x (stair integer, era text, level text, slot integer, text text, work boolean, options jsonb, answer integer)
), stale as (
  -- 문제가 바뀐 계단은 풀던 도전과 남은 오답 체크를 비운다. 이미 받은 점수는 그대로 남는다.
  select distinct q.stair from q join quiz.questions as o on o.stair = q.stair and o.slot = q.slot where (o.text, o.options, o.answer) is distinct from (q.text, q.options, q.answer)
), gone as (
  delete from quiz.attempts where closed is null and stair in (select stair from stale)
), cleared as (
  update quiz.attempts set todo = '{}' where closed is not null and todo <> '{}' and stair in (select stair from stale)
), s as (
  insert into quiz.stairs select distinct stair, era, level from q
  on conflict (stair) do update set era = excluded.era, level = excluded.level returning stair
), done as (
  insert into quiz.questions (stair, slot, text, work, options, answer) select stair, slot, text, work, options, answer from q
  on conflict (stair, slot) do update set text = excluded.text, work = excluded.work, options = excluded.options, answer = excluded.answer returning 1
)
select count(*) as "등록한 문제" from done;`);
