// 비공개 문제 저장소에서 천 계단을 만든다: node tools/make_questions.mjs ../hanpan-questions
// 1) game/first.js: 로그인하지 않고 푸는 1~50계단  2) game/daily.js: 친구 대결 30일치
// 3) ../hanpan-questions/questions.json: 서버에 올릴 전체 문제. 정답이 들어 있으므로 공개하지 않는다.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CATS, KEYS, arrange, check, daily, pack, readFile, stagesOf } from './questions.mjs';

const dir = resolve(process.argv[2] ?? '../hanpan-questions');
const files = KEYS.map((key, i) => readFile(readFileSync(`${dir}/climb/${key}.txt`, 'utf8'), CATS[i]));
const topics = await Promise.all(['world.mjs', 'music.mjs'].filter((f) => existsSync(`${dir}/${f}`)).map((f) => import(pathToFileURL(`${dir}/${f}`))));
const climb = arrange(files);
const days = daily(files);
check([...climb, ...topics.flatMap(stagesOf), { n: 1, quiz: days }]);

const line = (q) => [q.cat, q.text, ...q.options, q.why].join(' | ');
const file = (name, about, text) => {
  if (/[`\\]|\$\{/.test(text)) throw new Error(`${name}: 쓸 수 없는 글자가 있어요.`);
  writeFileSync(`game/${name}.js`, `// ${about}\n// tools/make_questions.mjs가 만든다. 직접 고치지 않는다. 한 줄: 분야 | 질문 | 정답 | 오답 | 오답 | 오답 | 해설\nexport const ${name.toUpperCase()} = \`\n${text}\n\`;\n`);
};
file('first', '1~50계단의 문제. 빈 줄로 계단을 나눈다.', climb.slice(0, 50).map((s) => s.quiz.map(line).join('\n')).join('\n\n'));
file('daily', '친구 대결 30일치. 하루에 세 문제씩 쓴다.', days.map(line).join('\n'));
const all = pack([...climb, ...topics.flatMap(stagesOf)], topics.map((t) => t.TOPIC));
writeFileSync(`${dir}/questions.json`, JSON.stringify(all));
console.log(`${all.stairs.length}계단, ${all.stairs.reduce((sum, s) => sum + s[4].length, 0)}문제`);
