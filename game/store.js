import { settle, clampKarma, winnerOf } from './rules.js';
import { matchId } from './link.js';
import { STAIRS, need, badgeOf } from './stairs.js';
import { PLAIN, cleanWear } from './wear.js';

const KEY = 'oneul-hanpan-v1';
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(7)), (b) => (b % 36).toString(36)).join('');

// me.rank: 전체 랭킹에 참가하면 1. log: 계단 도전 기록 [계단, 맞힌 수, 시각, 채점, 문제 수(없으면 10)]. 채점이 1이면 서버가 채점한 것, 2면 서버가 채점했지만 순위에서 0점, 없으면 이 기기에서 연습한 것
// me.o: 옷차림 (wear.js). ids: 다른 기기의 기록과 합치기 전에 쓰던 참가자 번호. at: 내 정보와 계단을 마지막으로 바꾼 때
export const fresh = () => ({
  ids: [],
  me: { u: newId(), n: '', c: '', o: PLAIN, m: '', karma: 0, last: '', coins: 0, streak: 0, lastDay: -1, rank: 0, at: 0 },
  // top: 오른 계단 수, now: 풀고 있는 계단, last: 방금 끝낸 계단의 결과 (a: 고른 답, left: 아직 오답 체크를 하지 않은 문제)
  // held: 다른 계단을 푸느라 잠시 멈춘 계단 {계단: now}
  // now와 last에 id가 있으면 서버가 채점하는 도전이고, items에 받은 문제가 있다.
  // combo, best: 첫 도전에서 이어서 맞힌 수와 그 최고 기록, badges: 분야마다 첫 도전에 맞힌 수
  // v: 계단 규칙의 판, old: 한 계단이 열 문제이던 때(v 1) 오른 계단. 그때 열린 옷은 계속 입을 수 있다.
  climb: { top: 0, now: null, last: null, held: {}, at: 0, combo: 0, best: 0, badges: {}, v: 2, old: 0 },
  log: [],
  plays: {}, drafts: {}, guesses: {}, matches: {}, claims: {},
});

/** 없는 항목을 기본값으로 채운다. 예전 규칙으로 풀던 연습은 문제가 바뀌었으므로 비운다. */
function climbOf(saved = {}) {
  const climb = { ...fresh().climb, ...saved };
  if (saved.v === 2 || !saved.top && !saved.now && !saved.last) return climb;
  const graded = (x) => (x?.id ? x : null);
  return { ...climb, v: 2, old: climb.top, now: graded(climb.now), last: graded(climb.last), held: Object.fromEntries(Object.entries(climb.held).filter(([, x]) => x.id)) };
}

export function load(storage) {
  try {
    const saved = JSON.parse(storage.getItem(KEY));
    if (saved?.me?.u) return { ...fresh(), ...saved, me: { ...fresh().me, ...saved.me, o: cleanWear(saved.me.o) }, climb: climbOf(saved.climb) };
  } catch { /* 저장값이 없거나 손상됨: 새로 시작 */ }
  return fresh();
}

/** 계단 문제의 답을 하나 적는다. 다 채우면 채점하고, 통과하면 한 계단 오른다. 서버가 채점하는 도전은 적기만 한다. */
export function answerStair(state, pick) {
  const { climb } = state;
  const { n, a } = climb.now;
  a.push(pick);
  climb.at = Date.now();
  if (climb.now.id || a.length < STAIRS[n - 1].quiz.length) return;
  const { quiz } = STAIRS[n - 1];
  const left = quiz.flatMap((q, i) => (q.answer === a[i] ? [] : [i]));
  const right = quiz.length - left.length;
  const passed = right >= need(quiz.length);
  climb.last = { n, right, passed, a, left, wrong: [...left], again: n <= climb.top, earned: collect(state, n, quiz, left) };
  if (passed) climb.top = Math.max(climb.top, n);
  climb.now = null;
  state.log.push([n, right, climb.at, 0, quiz.length]);
}

/** 첫 도전이면 연속 정답과 분야별 배지를 센다. 기록을 적기 전에 부른다. @returns 새로 받은 배지 [[분야, 배지]] */
function collect({ climb, log }, n, items, left) {
  if (log.some((x) => x[0] === n)) return [];
  const earned = [];
  items.forEach(({ cat }, i) => {
    if (left.includes(i)) { climb.combo = 0; return; }
    climb.combo += 1;
    climb.best = Math.max(climb.best, climb.combo);
    if (!cat) return;
    const had = badgeOf(climb.badges[cat]);
    climb.badges[cat] = (climb.badges[cat] ?? 0) + 1;
    const now = badgeOf(climb.badges[cat]);
    if (now !== had) earned.push([cat, now]);
  });
  return earned;
}

/** 분야: 1~1000계단은 천 계단(1), 그 밖은 계단 번호의 천 자리 (supabase/setup.sql의 quiz.topic_of) */
export const topicOf = (n) => (n <= 1000 ? 1 : Math.floor(n / 1000));
/** 한 분야의 도전 기록만 */
export const logOf = (state, topic) => ({ log: state.log.filter((x) => topicOf(x[0]) === topic) });

/** 서버의 채점 결과를 적는다. */
export function gradeStair(state, { n, right, left, a, at, fair, more, why }) {
  const { climb } = state;
  const { id, items, era, level } = climb.now;
  const passed = right >= need(items.length);
  climb.last = { id, items, era, level, n, right, passed, a, left, wrong: [...left], more, why, earned: collect(state, n, items, left), again: topicOf(n) === 1 && n <= climb.top };
  if (passed && topicOf(n) === 1) climb.top = Math.max(climb.top, n);
  climb.now = null;
  climb.at = Date.now();
  state.log = joinLogs(state.log, [[n, right, at, fair ? 1 : 2, items.length]]);
}

/** 못 오른 계단은 오답 체크를 마쳐야 다시 도전할 수 있다. */
export const mustReview = ({ climb }) => Boolean(!climb.now && climb.last?.left?.length && !climb.last.passed && climb.last.n === climb.top + 1);

const joinLogs = (a, b) => [...new Map([...a, ...b].map((x) => [x.slice(0, 4).join(), x])).values()].sort((x, y) => x[2] - y[2]);
/** 서버에 있는 도전 기록으로 바꾼다. 이 기기에서 연습한 기록은 남긴다. */
export const useServerLog = (state, log) => { state.log = joinLogs(state.log.filter((x) => !x[3]), log); };
/** 이 도전으로 계단을 통과했는지 */
export const passedBy = ([, right, , , size = 10]) => right >= need(size);
const pointsOf = ([, right, , mark]) => (mark === 2 ? 0 : right * 10);

/** 계단 하나의 도전 기록. 도전한 적이 없으면 null. graded: 서버가 채점한 기록만 본다 */
export function recordOf(state, n, graded = false) {
  const tries = state.log.filter((x) => x[0] === n && (!graded || x[3])).sort((x, y) => x[2] - y[2]).map((x) => ({ score: pointsOf(x), right: x[1], at: x[2], fast: x[3] === 2, passed: passedBy(x) }));
  if (!tries.length) return null;
  const scores = tries.map((t) => t.score);
  return { tries, first: scores[0], best: Math.max(...scores), worst: Math.min(...scores), once: tries[0].passed && !tries[0].fast, passed: tries.some((t) => t.passed) };
}

/**
 * 누적 점수: 통과한 계단마다 첫 도전 점수를 더한다. 답을 알고 다시 풀어 얻은 점수는 넣지 않는다.
 * graded면 서버가 채점한 기록만 센다. 서버(supabase/setup.sql의 quiz.rank)도 같은 방법으로 센다.
 */
export function totals(state, graded = false) {
  const stairs = new Map();
  for (const x of [...state.log].sort((a, b) => a[2] - b[2])) {
    if (graded && !x[3]) continue;
    const s = stairs.get(x[0]) ?? { first: pointsOf(x), once: passedBy(x) && x[3] !== 2, tries: 0, passed: false };
    s.tries += 1;
    s.passed ||= passedBy(x);
    stairs.set(x[0], s);
  }
  const sum = { score: 0, once: 0, tries: 0 };
  for (const s of stairs.values()) {
    if (!s.passed) continue;
    sum.score += s.first;
    sum.tries += s.tries;
    if (s.once) sum.once += 1;
  }
  return sum;
}

/** @returns 저장 성공 여부 (사생활 보호 모드 등에서는 실패할 수 있다) */
export function save(storage, state) {
  try {
    storage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function finishPlay(state, day, play) {
  if (state.plays[day]) return;
  state.plays[day] = play;
  delete state.drafts[day];
  const { me } = state;
  if (day > me.lastDay) {
    me.streak = day === me.lastDay + 1 ? me.streak + 1 : 1;
    me.lastDay = day;
  }
}

export const isMe = (state, u) => state.me.u === u || state.ids.includes(u);

export function roleIn(state, match) {
  if (isMe(state, match.A.u)) return 'A';
  if (isMe(state, match.B.u)) return 'B';
  return state.claims[matchId(match)] ?? null;
}

/**
 * 대결을 기록하고, 결정이 끝났으면 돈과 업을 한 번만 반영한다.
 * 이미 기록된 승자의 결정은 다른 링크로 바꿀 수 없다.
 */
export function recordMatch(state, incoming, role, now = Date.now()) {
  const mid = matchId(incoming);
  const saved = state.matches[mid];
  const match = saved && (saved.match.z || !incoming.z) ? saved.match : incoming;
  const entry = { at: now, paid: false, ...saved, match, role };
  const result = settle(match);
  if (result && !entry.paid) {
    entry.paid = true;
    state.me.coins += result[role].coins;
    state.me.karma = clampKarma(state.me.karma + result[role].karma);
    if (winnerOf(match) === role) state.me.last = match.z;
  }
  state.matches[mid] = entry;
  return entry;
}

/** 두 기기의 기록을 합친다. 어느 쪽에서 한 일도 사라지지 않고, 같은 대결의 돈은 한 번만 센다. */
export function merge(server, local) {
  const [a, b] = [server, local].map((s) => ({ ...fresh(), ...s, me: { ...fresh().me, ...s.me }, climb: climbOf(s.climb) }));
  const matches = { ...b.matches };
  for (const [mid, e] of Object.entries(a.matches)) if (!matches[mid] || e.paid || !matches[mid].paid) matches[mid] = e;
  const plays = { ...b.plays };
  for (const [day, p] of Object.entries(a.plays)) if (!plays[day]?.sent || p.sent) plays[day] = p;
  const drafts = Object.fromEntries(Object.entries({ ...a.drafts, ...b.drafts }).filter(([day]) => !plays[day]));

  const newer = b.climb.at > a.climb.at ? b.climb : a.climb;
  const top = Math.max(a.climb.top, b.climb.top);
  const cats = Object.keys({ ...a.climb.badges, ...b.climb.badges });
  const badges = Object.fromEntries(cats.map((cat) => [cat, Math.max(a.climb.badges[cat] ?? 0, b.climb.badges[cat] ?? 0)]));
  const climb = { ...newer, top, badges, best: Math.max(a.climb.best, b.climb.best), old: Math.max(a.climb.old, b.climb.old), now: newer.now?.id || newer.now?.n === top + 1 ? newer.now : null };

  const profile = b.me.at > a.me.at || !a.me.n ? b.me : a.me;
  const days = b.me.lastDay > a.me.lastDay || (b.me.lastDay === a.me.lastDay && b.me.streak > a.me.streak) ? b.me : a.me;
  const me = { ...a.me, n: profile.n, c: profile.c || a.me.c || b.me.c, o: cleanWear(profile.o), m: profile.m, rank: profile.rank, at: profile.at, streak: days.streak, lastDay: days.lastDay, ...purse(a, b, matches) };
  const log = joinLogs(a.log, b.log);
  const ids = [...new Set([...a.ids, ...b.ids, b.me.u])].filter((u) => u !== me.u);
  return { ids, me, climb, log, plays, drafts, matches, guesses: { ...a.guesses, ...b.guesses }, claims: { ...a.claims, ...b.claims } };
}

/** 돈과 업. 한쪽 기록이 다른 쪽을 모두 담고 있으면 그대로 쓰고, 갈라졌으면 대결을 차례로 다시 계산한다. */
function purse(a, b, matches) {
  const paid = (s) => Object.keys(s.matches).filter((mid) => s.matches[mid].paid);
  const covers = (x, y) => paid(y).every((mid) => x.matches[mid]?.paid);
  const same = covers(a, b) ? a : covers(b, a) ? b : null;
  if (same) return { coins: same.me.coins, karma: same.me.karma, last: same.me.last };
  const sum = { coins: 0, karma: 0, last: '' };
  for (const { match, role } of Object.values(matches).filter((e) => e.paid).sort((x, y) => x.at - y.at)) {
    const got = settle(match)[role];
    sum.coins += got.coins;
    sum.karma = clampKarma(sum.karma + got.karma);
    if (winnerOf(match) === role) sum.last = match.z;
  }
  return sum;
}
