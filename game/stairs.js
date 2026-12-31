// 천 계단의 규칙. 문제는 1~50계단만 게임 파일(first.js)에 있고, 51계단부터는 정답을 공개하지 않으므로 서버에만 둔다.
// 문제를 고치는 방법: docs/로그인_설정_안내.md 6절
import { place } from './mix.js';
import { FIRST } from './first.js';

export const GOAL = 1000;
export const CATS = ['아이돌·K-POP', '연예·방송·영화', '생활상식', '음식·여행', '스포츠', '과학·자연', '역사·문화', '넌센스·추리'];
/** [이 구간의 마지막 계단, 난이도]. 구간 안에서도 위로 갈수록 어려워진다. */
export const TIERS = [[400, '쉬움'], [800, '어려움'], [850, '매우 어려움'], [900, '전문가'], [950, '초고난도'], [1000, '퀴즈 마스터']];
export const tierOf = (n) => TIERS.find(([last]) => n <= last) ?? TIERS.at(-1);

/** 백 계단마다 보스 퀴즈, 그 사이 쉰 번째 계단마다 특별 도전 */
export const kindOf = (n) => (n > GOAL ? '' : n % 100 === 0 ? '보스 퀴즈' : n % 50 === 0 ? '특별 도전' : '');
/** 한 번에 푸는 문제 수. 서버의 quiz.stairs.size와 같다. */
export const sizeOf = (n) => (n > GOAL || n % 100 === 0 ? 10 : 3);
/** 통과하려면 맞혀야 하는 수: 3문제 중 2개, 10문제 중 7개. 서버의 quiz.ok와 같다. */
export const need = (size) => Math.ceil((size * 2) / 3);

const TITLES = ['첫걸음 졸업', '골목대장', '상식 부자', '척척박사', '만물박사', '지식 사냥꾼', '퀴즈 고수', '천하제일', '살아 있는 전설', '퀴즈 마스터'];
/** 보스 퀴즈를 넘을 때마다 바뀌는 칭호. 100계단 전에는 빈 글 */
export const titleOf = (top) => TITLES[Math.min(Math.floor(top / 100), TITLES.length) - 1] ?? '';
/** 이 계단에 오르면 받는 엽전. 열 계단마다 있다. */
export const prizeAt = (n) => (n % 10 ? 0 : n % 100 === 0 ? 500 : n % 50 === 0 ? 200 : 50);
export const prizes = (top) => { let sum = 0; for (let n = 10; n <= top; n += 10) sum += prizeAt(n); return sum; };

/** 분야마다 첫 도전에 맞힌 문제를 모아 받는 배지 */
export const BADGES = [[10, '동'], [50, '은'], [150, '금'], [300, '옥']];
export const badgeOf = (count = 0) => BADGES.findLast(([least]) => count >= least)?.[1] ?? '';

/** 한 줄 형식: 분야 | 질문 | 정답 | 오답 | 오답 | 오답 | 해설. index는 보기를 섞는 데 쓴다. */
export function readQuiz(line, index) {
  const [cat, text, right, a, b, c, why] = line.split(' | ');
  return { cat, text, ...place(right, [a, b, c], index, 900), why };
}
export const eraOf = (n, quiz) => kindOf(n) || [...new Set(quiz.map((q) => q.cat))].join(', ');

/** 게임 파일에 있는 계단. STAIRS[0]이 1계단이다. */
export const STAIRS = FIRST.trim().split('\n\n').map((block, s) => {
  const quiz = block.split('\n').map((line, i) => readQuiz(line, s * 3 + i));
  return { era: eraOf(s + 1, quiz), level: tierOf(s + 1)[1], quiz };
});
