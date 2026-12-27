import test from 'node:test';
import assert from 'node:assert/strict';
import { SETS } from '../game/content.js';
import { score, settle, winnerOf, withKarma, clampKarma, VERDICTS, POT, talkTopic } from '../game/rules.js';
import { encode, decode, matchId } from '../game/link.js';
import { load, recordMatch, finishPlay, roleIn } from '../game/store.js';

const right = SETS[0].quiz.map((x) => x.answer);
const player = (u, over = {}) => ({ u, n: '가나', m: 'INFP', k: 0, l: '', a: right, t: [10, 10, 10], p: 2, ...over });
const match = (over = {}) => ({
  v: 1, c: 'chall001', d: 0, A: player('aaaaaa'), w: [0, 1, 2],
  B: player('bbbbbb', { p: 0 }), g: [0, 1, 1], h: 'ENFP', z: '', o: '', ...over,
});
const memory = () => ({ getItem: () => null, setItem() {} });

test('문제: 7일치 구성이 완전하다', () => {
  assert.equal(SETS.length, 7);
  for (const s of SETS) {
    assert.equal(s.quiz.length, 3);
    assert.equal(s.mind.length, 3);
    for (const x of [...s.quiz, ...s.mind]) assert.equal(new Set(x.options).size, 4);
    for (const x of s.quiz) assert.ok(x.options[x.answer] && x.why);
    const p = s.puzzle;
    if (p.kind === 'tiles') for (const c of p.answer) assert.equal(p.tiles.filter((t) => t === c).length, 1);
    else assert.ok(p.options[p.answer]);
  }
});

test('퍼즐: 논리 문제의 정답이 하나뿐이다', () => {
  const only = (cands, ok) => cands.filter(ok);
  const trues = (...xs) => xs.filter(Boolean).length;
  assert.deepEqual(only([0, 1, 2], (k) => trues(k === 0, k !== 1, k !== 0) === 1), [SETS[0].puzzle.answer]);
  assert.deepEqual(only([0, 1, 2], (k) => trues(k !== 0, k === 2, k !== 2) === 1), [SETS[6].puzzle.answer]);
  const perms = (xs) => (xs.length ? xs.flatMap((x) => perms(xs.filter((y) => y !== x)).map((r) => [x, ...r])) : [[]]);
  const before = (o, x, y) => o.indexOf(x) < o.indexOf(y);
  const orders = perms(SETS[3].puzzle.options).filter((o) => before(o, '지우', '하늘') && before(o, '서준', '지우') && before(o, '하늘', '민서'));
  assert.deepEqual(orders.map((o) => o[2]), [SETS[3].puzzle.options[SETS[3].puzzle.answer]]);
});

test('점수: 최고 720점, 오답과 시간 초과는 0점', () => {
  assert.equal(score(0, player('aaaaaa', { t: [20, 20, 20] })), 720);
  assert.equal(score(0, player('aaaaaa', { a: [-1, -1, -1], t: [20, 20, 20], p: 0 })), 0);
  assert.equal(score(0, player('aaaaaa', { p: 1 })), 560);
});

test('보상: 승자가 정하기 전에는 지급하지 않는다', () => {
  assert.equal(winnerOf(match()), 'A');
  assert.equal(settle(match()), null);
  assert.deepEqual(settle(match({ z: 'take' })), { A: { coins: 100, karma: -2 }, B: { coins: 0, karma: 0 } });
});

test('보상: 무승부는 결정 없이 반씩 나눈다', () => {
  assert.deepEqual(settle(match({ B: player('bbbbbb') })), { A: { coins: 50, karma: 0 }, B: { coins: 50, karma: 0 } });
});

test('업: 배분의 합은 100냥이고, 업에 따라 받는 돈이 달라진다', () => {
  for (const v of Object.values(VERDICTS)) assert.equal(v.win + v.lose, POT);
  assert.equal(withKarma(100, -10), 50);
  assert.equal(withKarma(50, 10), 75);
});

test('업: 독차지는 처음에만 이득이고, 계속하면 나눔보다 적게 받는다', () => {
  // 승패를 번갈아 하고 상대는 늘 승자 우대를 고른다고 가정
  const run = (id, rounds) => {
    let karma = 0; let coins = 0;
    for (let i = 0; i < rounds; i++) {
      if (i % 2 === 0) { coins += withKarma(VERDICTS[id].win, karma); karma = clampKarma(karma + VERDICTS[id].karma); }
      else coins += withKarma(VERDICTS.merit.lose, karma);
    }
    return coins;
  };
  assert.ok(run('take', 2) > run('share', 2));
  assert.ok(run('take', 30) < run('share', 30));
});

test('링크: 한글을 포함해 그대로 복원된다', () => {
  const m = match({ z: 'give', o: '떡볶이 사 줘 🙏' });
  assert.deepEqual(decode(encode(m)), m);
});

test('링크: 잘못되거나 조작된 값은 거부하거나 버린다', () => {
  assert.equal(decode('엉터리'), null);
  assert.equal(decode(encode(match({ d: -1 }))), null);
  assert.equal(decode(encode(match({ A: player('aaaaaa', { t: [999, 0, 0] }) }))), null);
  assert.equal(decode(encode(match({ B: player('aaaaaa') }))), null);
  assert.equal(decode(encode(match({ z: 'constructor' }))).z, '');
  assert.equal(decode(encode(match({ A: player('aaaaaa', { k: 99 }) }))).A.k, 10);
});

test('기록: 같은 링크를 여러 번 열어도 한 번만 지급한다', () => {
  const s = load(memory());
  s.me.u = 'aaaaaa';
  recordMatch(s, match(), 'A');
  assert.equal(s.me.coins, 0);
  recordMatch(s, match({ z: 'share' }), 'A');
  recordMatch(s, match({ z: 'share' }), 'A');
  assert.deepEqual([s.me.coins, s.me.karma, s.me.last], [50, 2, 'share']);
});

test('기록: 내려진 결정은 다른 링크로 바뀌지 않는다', () => {
  const s = load(memory());
  recordMatch(s, match({ z: 'take' }), 'B');
  const e = recordMatch(s, match({ z: 'give' }), 'B');
  assert.equal(e.match.z, 'take');
  assert.equal(s.me.coins, 0);
});

test('기록: 참가자 구분과 연속 참여일', () => {
  const s = load(memory());
  assert.equal(roleIn(s, match()), null);
  s.claims[matchId(match())] = 'B';
  assert.equal(roleIn(s, match()), 'B');
  finishPlay(s, 5, {}); finishPlay(s, 6, {}); finishPlay(s, 3, {});
  assert.equal(s.me.streak, 2);
  finishPlay(s, 9, {});
  assert.equal(s.me.streak, 1);
});

test('MBTI: 다른 성향이 있으면 그 주제를 고르고, 비공개면 만들지 않는다', () => {
  assert.equal(talkTopic('INFP', 'ENFP', 4).letters, 'E·I');
  assert.ok(talkTopic('INFP', 'INFP', 4).text);
  assert.equal(talkTopic('', 'ENFP', 4), null);
});
