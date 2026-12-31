// 문제 파일을 읽어 천 계단에 배치하고, 서버에 올릴 모양으로 바꾼다. 쓰는 법: tools/make_questions.mjs
import { CATS, GOAL, TIERS, eraOf, kindOf, sizeOf, tierOf } from '../game/stairs.js';

export const fail = (why) => { throw new Error(why); };
export const KEYS = ['kpop', 'screen', 'life', 'food', 'sports', 'science', 'history', 'riddle']; // CATS와 같은 순서
export const BANDS = ['easy', 'hard', 'very', 'expert', 'ultra', 'master']; // TIERS와 같은 순서

/** 분야 파일 하나를 읽는다. 머리말은 # duel(친구 대결)과 BANDS, 한 줄은 질문 | 정답 | 오답 | 오답 | 오답 | 해설 */
export function readFile(text, cat) {
  return Object.fromEntries(text.trim().split(/^# /m).filter(Boolean).map((part) => {
    const [name, ...lines] = part.trim().split('\n');
    return [name.trim(), lines.map((line) => {
      const [ask, ...rest] = line.split(' | ').map((x) => x.trim());
      if (rest.length !== 5 || rest.some((x) => !x)) fail(`칸 수 확인 (${cat}): ${line}`);
      return { cat, text: ask, options: rest.slice(0, 4), answer: 0, why: rest[4] };
    })];
  }));
}

/** 앞에서부터 count개를 꺼낸다. 되도록 한 계단에 같은 분야가 겹치지 않게 한다. */
function pull(pool, count, from = 0) {
  const out = [];
  for (let limit = 1; out.length < count; limit += 1) {
    for (let i = Math.min(from, Math.max(0, pool.length - count)); i < pool.length && out.length < count;) {
      if (out.filter((q) => q.cat === pool[i].cat).length < limit) out.push(...pool.splice(i, 1)); else i += 1;
    }
    if (limit > count) fail('문제가 모자라요.');
  }
  return out;
}

/** 여덟 분야를 쉬운 순서로 섞어 천 계단에 놓는다. @returns [{n, era, level, quiz}] 1000개 */
export function arrange(files) {
  let n = 0;
  return TIERS.flatMap(([last], b) => {
    const all = files.flatMap((f) => (f[BANDS[b]] ?? []).map((q, i, list) => ({ q, at: (i + 0.5) / list.length }))).sort((x, y) => x.at - y.at).map((x) => x.q);
    let want = 0;
    for (let k = n + 1; k <= last; k += 1) want += sizeOf(k);
    if (all.length < want) fail(`${BANDS[b]} 문제가 ${want - all.length}개 모자라요.`);
    // 남는 문제는 난이도가 고르게 이어지도록 띄엄띄엄 뺀다.
    const extra = all.length - want;
    const skip = new Set(Array.from({ length: extra }, (_, i) => Math.floor(((i + 0.5) * all.length) / extra)));
    const pool = all.filter((_, i) => !skip.has(i));
    const out = [];
    while (n < last) {
      n += 1;
      const quiz = pull(pool, sizeOf(n), kindOf(n) ? 48 : 0); // 보스 퀴즈와 특별 도전은 조금 뒤의 어려운 문제를 당겨 쓴다
      out.push({ n, era: eraOf(n, quiz), level: tierOf(n)[1], quiz });
    }
    return out;
  });
}

/** 친구 대결 30일치: 하루에 서로 다른 분야 세 문제 */
export const daily = (files) => Array.from({ length: 90 }, (_, i) => files[i % 8].duel[Math.floor(i / 8)] ?? fail('친구 대결 문제가 모자라요.'));

const LEVELS = [['easy', '쉬움'], ['normal', '보통'], ['hard', '어려움']];
/** 분야별 지식 대결 파일: TOPIC = { id, name }, STAGES = [{ stage, name, easy, normal, hard }], 한 줄은 질문 | 정답 | 오답 | 오답 | 오답 */
export const stagesOf = ({ TOPIC, STAGES }) => STAGES.flatMap(({ stage, name, ...texts }) => LEVELS.map(([key, level], k) => ({
  n: TOPIC.id * 1000 + stage * 10 + k + 1, era: name, level,
  quiz: texts[key].trim().split('\n').map((l) => { const [text, ...options] = l.split(' | '); return { text, options, answer: 0 }; }),
})));

/** 서버의 quiz.load가 읽는 모양 */
export const pack = (stairs, topics = []) => ({
  topics: topics.map((t) => [t.id, t.name]),
  stairs: stairs.map(({ n, era, level, quiz }) => [n, era, level, sizeOf(n), quiz.map((q) => [q.text, q.cat ?? null, q.answer, ...q.options, q.why ?? null])]),
});

export function check(stairs) {
  const seen = new Set();
  for (const { n, quiz } of stairs) {
    if (quiz.length < sizeOf(n)) fail(`${n}계단: 문제가 ${quiz.length}개뿐이에요.`);
    for (const { text, options } of quiz) {
      if (options.length !== 4 || new Set(options).size !== 4 || options.some((o) => !o.trim())) fail(`보기 확인: ${text}`);
      if (seen.has(text)) fail(`같은 문제: ${text}`);
      seen.add(text);
    }
  }
  return stairs;
}
export { CATS, GOAL };
