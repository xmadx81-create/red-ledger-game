// 문제 파일을 읽어 서버에 등록할 줄로 바꾸고 형식을 확인한다. 형식 설명: tools/make_questions.mjs
const LEVELS = [['easy', '쉬움'], ['normal', '보통'], ['hard', '어려움']];
export const fail = (why) => { throw new Error(why); };

export function rowsOf({ STAIRS, FIRST = 1, TOPIC, STAGES }) {
  if (STAIRS) return STAIRS.flatMap(({ era, level, quiz }, i) => quiz.map((q, slot) => ({ stair: FIRST + i, era, level, slot, text: q.text, work: Boolean(q.work), options: q.options, answer: q.answer })));
  return STAGES.flatMap(({ stage, name, ...texts }) => LEVELS.flatMap(([key, level], k) => {
    const lines = texts[key].trim().split('\n').map((l) => l.split(' | '));
    if (lines.length < 10) fail(`${name} ${level}: 문제가 ${lines.length}개뿐이에요.`);
    return lines.map(([text, ...options], slot) => ({ stair: TOPIC.id * 1000 + stage * 10 + k + 1, era: name, level, slot, text, work: false, options, answer: 0 }));
  }));
}

export function check(rows) {
  const seen = new Set();
  for (const { text, options } of rows) {
    if (options.length !== 4 || new Set(options).size !== 4 || options.some((o) => !o.trim())) fail(`보기 확인: ${text}`);
    if (seen.has(text)) fail(`같은 문제: ${text}`);
    seen.add(text);
  }
  return rows;
}
