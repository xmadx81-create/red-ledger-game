// 문제를 서버에 등록할 SQL을 만든다: node tools/make_questions.mjs [문제 파일] [첫 계단] > 등록.sql
// 문제 파일은 game/stairs.js처럼 STAIRS를 내보낸다. 51계단부터의 문제 파일은 정답이 들어 있으므로 비공개 저장소에만 둔다.
import { pathToFileURL } from 'node:url';

const [file = 'game/stairs.js', first = '1'] = process.argv.slice(2);
const { STAIRS } = await import(pathToFileURL(file));
const rows = STAIRS.flatMap(({ era, level, quiz }, i) => quiz.map((q, slot) => ({ stair: Number(first) + i, era, level, slot, text: q.text, work: Boolean(q.work), options: q.options, answer: q.answer })));
const data = `$quiz$[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]$quiz$`;

console.log(`-- 문제 등록 (${rows[0].stair}~${rows.at(-1).stair}계단, ${rows.length}문제). 다시 실행하면 같은 자리의 문제를 고친다.
with q as materialized (
  select * from jsonb_to_recordset(${data})
    as x (stair integer, era text, level text, slot integer, text text, work boolean, options jsonb, answer integer)
), s as (
  insert into quiz.stairs select distinct stair, era, level from q
  on conflict (stair) do update set era = excluded.era, level = excluded.level returning stair
), done as (
  insert into quiz.questions (stair, slot, text, work, options, answer) select stair, slot, text, work, options, answer from q
  on conflict (stair, slot) do update set text = excluded.text, work = excluded.work, options = excluded.options, answer = excluded.answer returning 1
)
select count(*) as "등록한 문제" from done;`);
