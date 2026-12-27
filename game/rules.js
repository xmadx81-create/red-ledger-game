import { setFor } from './content.js';

export const QUIZ_SECONDS = 20;
export const PUZZLE_SECONDS = 120;
export const KARMA_LIMIT = 10;
export const POT = 100;
const KARMA_RATE = 0.05;

// 승자가 고르는 배분. win/lose는 각자의 기본 몫, karma는 승자의 업 변화.
/** 플레이어가 고르는 기본 캐릭터. 그림은 game/img/{m,w}-*.png */
export const CHARACTERS = { m: '남', w: '여' };

export const VERDICTS = {
  give: { name: '베풂', desc: '더 많이 건넨다', win: 30, lose: 70, karma: 3 },
  share: { name: '나눔', desc: '똑같이 나눈다', win: 50, lose: 50, karma: 2 },
  merit: { name: '승자 우대', desc: '이긴 만큼 가진다', win: 70, lose: 30, karma: 0 },
  take: { name: '독차지', desc: '전부 가진다', win: 100, lose: 0, karma: -2 },
};

export const clampKarma = (k) => Math.max(-KARMA_LIMIT, Math.min(KARMA_LIMIT, k));

/** 업 1점마다 받는 돈이 5%씩 늘거나 준다. */
export const withKarma = (share, karma) => Math.round(share * (1 + clampKarma(karma) * KARMA_RATE));

/** player.a: 퀴즈 답(-1은 시간 초과), player.t: 남은 초, player.p: 0 실패 · 1 힌트 사용 · 2 힌트 없이 해결 */
export function score(day, player) {
  const quiz = setFor(day).quiz.reduce(
    (sum, item, i) => sum + (player.a[i] === item.answer ? 100 + player.t[i] * 2 : 0), 0);
  return quiz + [0, 200, 300][player.p];
}

/** @returns 'A' | 'B' | 'tie' */
export function winnerOf(match) {
  const a = score(match.d, match.A);
  const b = score(match.d, match.B);
  return a === b ? 'tie' : a > b ? 'A' : 'B';
}

/** 양쪽의 돈과 업 변화. 승자가 아직 결정하지 않았으면 null. 업은 대결 당시 값으로 계산해 두 사람 화면이 같다. */
export function settle(match) {
  const winner = winnerOf(match);
  if (winner === 'tie') {
    return { A: { coins: withKarma(POT / 2, match.A.k), karma: 0 }, B: { coins: withKarma(POT / 2, match.B.k), karma: 0 } };
  }
  const verdict = VERDICTS[match.z];
  if (!verdict) return null;
  const side = (who) => (who === winner
    ? { coins: withKarma(verdict.win, match[who].k), karma: verdict.karma }
    : { coins: withKarma(verdict.lose, match[who].k), karma: 0 });
  return { A: side('A'), B: side('B') };
}

export const AXES = [
  { a: 'E', b: 'I', aText: '사람들과 있을 때 충전', bText: '혼자 있을 때 충전',
    same: '둘 다 충전 방법이 같아요. 다음 쉬는 날, 어떻게 보낼까요?',
    diff: '충전 방법이 달라요. 서로 지쳤을 때 어떻게 해 주면 좋은지 물어보세요.' },
  { a: 'S', b: 'N', aText: '지금 있는 사실에 눈길', bText: '앞으로의 가능성에 눈길',
    same: '세상을 보는 눈이 비슷해요. 요즘 가장 눈에 들어온 것은 무엇인가요?',
    diff: '한 명은 사실을, 한 명은 가능성을 먼저 봐요. 같은 영화를 보고 기억나는 장면을 비교해 보세요.' },
  { a: 'T', b: 'F', aText: '이유와 원칙으로 결정', bText: '마음과 관계로 결정',
    same: '결정하는 방식이 비슷해요. 최근 가장 고민한 결정은 무엇인가요?',
    diff: '결정하는 방식이 달라요. 고민이 있을 때 조언과 공감 중 무엇이 좋은지 물어보세요.' },
  { a: 'J', b: 'P', aText: '미리 정해 두면 편안', bText: '그때그때 정하면 편안',
    same: '계획하는 방식이 비슷해요. 같이 가고 싶은 곳을 하나씩 말해 보세요.',
    diff: '계획하는 방식이 달라요. 다음 만남에서 각자 무엇을 맡을지 정해 보세요.' },
];

export const isMbti = (m) => typeof m === 'string' && /^[EI][SN][TF][JP]$/.test(m);

/** 다른 점이 있으면 먼저, 없으면 같은 점으로 대화 주제를 고른다. */
export function talkTopic(m1, m2, day) {
  if (!isMbti(m1) || !isMbti(m2)) return null;
  const diff = AXES.filter((_, i) => m1[i] !== m2[i]);
  const pool = diff.length ? diff : AXES;
  const axis = pool[day % pool.length];
  return { letters: `${axis.a}·${axis.b}`, text: diff.length ? axis.diff : axis.same };
}

export const countSame = (x, y) => [...x].filter((v, i) => v === y[i]).length;
