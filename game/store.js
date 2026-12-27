import { settle, clampKarma, winnerOf } from './rules.js';
import { matchId } from './link.js';
import { STAIRS, PER_STAIR, PASS } from './stairs.js';

const KEY = 'oneul-hanpan-v1';
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(7)), (b) => (b % 36).toString(36)).join('');

const fresh = () => ({
  me: { u: newId(), n: '', c: '', m: '', karma: 0, last: '', coins: 0, streak: 0, lastDay: -1 },
  // top: 오른 계단 수, now: 풀고 있는 계단, last: 방금 끝낸 계단의 결과
  climb: { top: 0, now: null, last: null },
  plays: {}, drafts: {}, guesses: {}, matches: {}, claims: {},
});

export function load(storage) {
  try {
    const saved = JSON.parse(storage.getItem(KEY));
    if (saved?.me?.u) return { ...fresh(), ...saved };
  } catch { /* 저장값이 없거나 손상됨: 새로 시작 */ }
  return fresh();
}

/** 계단 문제의 답을 하나 적는다. 열 개를 채우면 채점하고, 통과하면 한 계단 오른다. */
export function answerStair(state, pick) {
  const { climb } = state;
  const { n, a } = climb.now;
  a.push(pick);
  if (a.length < PER_STAIR) return;
  const right = STAIRS[n - 1].quiz.filter((q, i) => q.answer === a[i]).length;
  const passed = right >= PASS;
  if (passed) climb.top = Math.max(climb.top, n);
  climb.last = { n, right, passed };
  climb.now = null;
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

export function roleIn(state, match) {
  if (match.A.u === state.me.u) return 'A';
  if (match.B.u === state.me.u) return 'B';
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
