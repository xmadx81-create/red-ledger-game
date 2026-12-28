import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { SETS, DAYS, setFor } from '../game/content.js';
import { score, settle, winnerOf, withKarma, clampKarma, VERDICTS, POT, talkTopic } from '../game/rules.js';
import { encode, decode, matchId } from '../game/link.js';
import { load, recordMatch, finishPlay, roleIn, answerStair, gradeStair, useServerLog, mustReview, recordOf, totals, merge } from '../game/store.js';
import { STAIRS, PER_STAIR, PASS, tierOf } from '../game/stairs.js';
import { PARTS, UNLOCKS, optionsOf, isOpen, cleanWear, readWear, nameOf } from '../game/wear.js';

const right = SETS[0].quiz.map((x) => x.answer);
const player = (u, over = {}) => ({ u, n: '가나', c: '', o: [0, 0, 0, 0, 0, 0], m: 'INFP', k: 0, l: '', a: right, t: [10, 10, 10], p: 2, ...over });
const match = (over = {}) => ({
  v: 1, c: 'chall001', d: 0, A: player('aaaaaa'), w: [0, 1, 2],
  B: player('bbbbbb', { p: 0 }), g: [0, 1, 1], h: 'ENFP', z: '', o: '', ...over,
});
const memory = () => ({ getItem: () => null, setItem() {} });

test('문제: 30일치 구성이 완전하다', () => {
  assert.equal(SETS.length, 30);
  assert.equal(DAYS.length, 30);
  const asked = DAYS.flatMap((s) => [...s.quiz, ...s.mind].map((x) => x.text));
  assert.equal(new Set(asked).size, asked.length);
  for (const s of [...SETS.slice(0, 7), ...DAYS]) {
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
  const orders = perms(SETS[3].puzzle.options).filter((o) => before(o, '지우', '수빈') && before(o, '서준', '지우') && before(o, '수빈', '민서'));
  assert.deepEqual(orders.map((o) => o[2]), [SETS[3].puzzle.options[SETS[3].puzzle.answer]]);
});

test('문제: 이미 보낸 도전장의 날짜는 그대로이고, 12월 29일부터 30일 동안 겹치지 않는다', () => {
  const start = Date.UTC(2026, 11, 29) / 86400000;
  for (let d = start - 7; d < start; d++) assert.equal(setFor(d), SETS[d % 7]);
  assert.equal(setFor(start), DAYS[0]);
  assert.equal(new Set(Array.from({ length: 30 }, (_, i) => setFor(start + i))).size, 30);
});

test('문제: 정답이 한 번호에 몰리지 않는다', () => {
  const most = (xs) => Math.max(...[0, 1, 2, 3].map((n) => xs.filter((x) => x === n).length)) / xs.length;
  assert.ok(most(DAYS.flatMap((s) => s.quiz.map((x) => x.answer))) <= 0.3);
  for (const size of [3, 4]) {
    const answers = DAYS.map((s) => s.puzzle).filter((p) => p.options?.length === size).map((p) => p.answer);
    assert.ok(most(answers) <= 1 / size + 0.1, `보기 ${size}개: ${answers}`);
  }
});

test('퍼즐: 추가한 논리 문제도 정답이 하나뿐이다', () => {
  const find = (title) => DAYS.map((s) => s.puzzle).filter((p) => p.title === title).at(-1);
  const answer = (p) => p.options[p.answer];
  const perms = (xs) => (xs.length ? xs.flatMap((x) => perms(xs.filter((y) => y !== x)).map((r) => [x, ...r])) : [[]]);
  const only = (cands, ok) => { const r = cands.filter(ok); assert.equal(r.length, 1); return r[0]; };

  const seats = find('나란히 앉은 네 사람');
  assert.equal(only(perms(seats.options), (o) => o[0] === '지훈' && o.indexOf('서연') === o.indexOf('민서') + 1 && o[3] !== '도윤')[3], answer(seats));
  const tall = find('키 순서');
  assert.equal(only(perms(tall.options), (o) => { const i = (n) => o.indexOf(n); return i('민서') < i('수빈') && i('수빈') < i('지우') && i('민서') < i('서준') && i('서준') < i('수빈'); })[1], answer(tall));
  const box = find('거짓 이름표');
  assert.equal(only(perms(box.options), (o) => o[0] !== '사과만' && o[1] !== '귤만' && o[2] === '사과만')[1], answer(box));
  const liar = find('한 명의 거짓말쟁이');
  assert.equal(only(liar.options, (x) => { const says = [x !== '민서', x === '서연', x !== '서연']; return ['지훈', '민서', '서연'].every((n, i) => says[i] === (n !== x)); }), answer(liar));
  const gem = find('보석이 든 상자');
  assert.equal(only(gem.options, (x) => [x !== '금', x === '금', x !== '구리'].filter(Boolean).length === 1), answer(gem));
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

const BEFORE_PLACE = 'AnuptjZxkjSrQIW4O5yD4llNGEkVzCTPPk';
const BEFORE_WEAR = '4uWgF1Ix4wNcfiTGZRsl2cBVT7ECiim';
const oldLink = (m) => `p=${Buffer.from(JSON.stringify(m)).toString('base64url')}`;

test('링크: 한글을 포함해 그대로 복원된다', () => {
  for (const m of [
    match({ z: 'give', o: '떡볶이 사 줘 🙏 "내기" #1' }),
    match({ A: player('zzzzzzzzzzzzzzzz', { c: 'w', o: [3, 4, 2, 5, 5, 9], n: '🙂가Aé나다라마바사', k: -10, l: 'take', a: [-1, 3, 0], t: [0, 20, 7], m: '' }), z: '' }),
    { v: 1, c: '000000', d: 20815, A: player('0a0a0a'), w: [3, 0, 3] },
  ]) assert.deepEqual(decode(encode(m)), m);
});

test('링크: 이전에 보낸 긴 링크도 열린다', () => {
  const m = match({ z: 'share', o: '또 하자' });
  assert.deepEqual(decode(oldLink(m)), m);
});

test('링크: 캐릭터가 없던 때 보낸 짧은 링크도 열린다', () => {
  const m = decode('c45HNUrHdyWsQShP6QFLtR6Hchig8g');
  assert.deepEqual([m.A.n, m.A.c, m.A.m, m.A.l, m.A.t, m.w], ['지우', '', 'INFP', 'share', [10, 9, 8], [0, 1, 2]]);
});

test('링크: 옷차림이 없던 때 보낸 링크도 열리고, 이상한 옷차림은 기본으로 바꾼다', () => {
  const m = decode(BEFORE_WEAR);
  assert.deepEqual([m.A.n, m.A.c, m.A.o], ['지우', 'w', [0, 0, 0, 0, 0, 0]]);
  const dressed = decode(BEFORE_PLACE);
  assert.deepEqual([dressed.A.n, dressed.A.o, dressed.w], ['지우', [1, 3, 1, 4, 5, 0], [0, 1, 2]]);
  assert.deepEqual(load({ getItem: () => JSON.stringify({ me: { u: 'aaaaaa', o: [1, 1, 1, 1, 1] } }) }).me.o, [1, 1, 1, 1, 1, 0]);
  assert.deepEqual(cleanWear([1, 99, -1, 1.5, '1']), [1, 0, 0, 0, 0, 0]);
  assert.deepEqual(cleanWear('갓'), [0, 0, 0, 0, 0, 0]);
});

test('꾸미기: 처음부터 있는 것을 빼고 모두 한 번씩, 30계단 안에 열린다', () => {
  const extras = PARTS.flatMap((p) => optionsOf(p.at, 'm').slice(1).map((_, i) => `${p.at}-${i + 1}`));
  assert.deepEqual(UNLOCKS.map(([, p, i]) => `${p}-${i}`).sort(), extras.sort());
  const stairs = UNLOCKS.map(([s]) => s);
  assert.deepEqual(stairs, [...new Set(stairs)].sort((a, b) => a - b));
  assert.ok(stairs.at(-1) <= STAIRS.length);
  assert.ok(isOpen(0, 0, 0) && !isOpen(3, 3, 1) && isOpen(4, 3, 1));
  for (const p of PARTS.slice(0, 2)) assert.equal(p.m.length, p.w.length);
});

test('꾸미기: 글에서 옷을 알아듣는다', () => {
  const wear = (text, c = 'm') => Object.entries(readWear(text, c).wear).map(([p, i]) => nameOf(p, i, c)).join(' ');
  assert.equal(wear('갓 쓰고 붉은 도포 입은 선비, 손에는 붓'), '도포 붉은색 갓 붓');
  assert.equal(wear('붉은도포'), '도포 붉은색');
  assert.equal(wear('검은 머리에 흰 한복', 'w'), '한복 흰색');
  assert.equal(wear('모자 벗고 안경 낀 탐정'), '코트 없음 안경');
  assert.equal(wear('갓 없이 관복'), '관복 없음');
  assert.equal(wear('활발한 사람'), '');
  assert.equal(wear('첨성대 앞에서 안경 쓴 장군', 'w'), '갑옷 투구 안경 첨성대');
  assert.deepEqual(readWear('왕관 쓰고 망토를 두른 장군', 'm').unknown, ['왕관', '망토']);
  for (const p of PARTS) for (const c of ['m', 'w']) optionsOf(p.at, c).forEach((x, i) => x.words.forEach((word) => assert.equal(readWear(word, c).wear[p.at], i, `${c} ${word}`)));
});

test('링크: 도전장은 짧고, 메신저가 끊지 않는 영문과 숫자만 쓴다', () => {
  const code = encode({ v: 1, c: 'abcdefg', d: 20815, A: player('hijklmn', { n: '지우' }), w: [0, 1, 2] });
  assert.match(code, /^[0-9A-Za-z]+$/);
  assert.ok(code.length <= 32, `${code.length}자`);
});

test('링크: 잘린 링크는 열리지 않는다', () => {
  const code = encode(match({ z: 'give', o: '고마워' }));
  for (let i = 0; i < code.length; i++) assert.equal(decode(code.slice(0, i)), null);
});

test('링크: 잘못되거나 조작된 값은 거부하거나 버린다', () => {
  assert.equal(decode('엉터리'), null);
  assert.equal(decode(oldLink(match({ d: -1 }))), null);
  assert.equal(decode(oldLink(match({ A: player('aaaaaa', { t: [999, 0, 0] }) }))), null);
  assert.equal(decode(oldLink(match({ B: player('aaaaaa') }))), null);
  assert.equal(decode(oldLink(match({ z: 'constructor' }))).z, '');
  assert.equal(decode(oldLink(match({ A: player('aaaaaa', { k: 99 }) }))).A.k, 10);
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

test('계단: 계단마다 겹치지 않는 열 문제가 있고 작품·기록물이 셋씩 들어간다', () => {
  assert.equal(STAIRS.length % 10, 0);
  const all = STAIRS.flatMap((s) => s.quiz);
  assert.equal(new Set(all.map((q) => q.text)).size, all.length);
  for (const s of STAIRS) {
    assert.equal(s.quiz.length, PER_STAIR);
    assert.equal(s.quiz.filter((q) => q.work).length, 3);
    for (const q of s.quiz) assert.equal(new Set(q.options).size, 4, q.text);
  }
  for (const n of [0, 1, 2, 3]) assert.ok(all.filter((q) => q.answer === n).length <= all.length * 0.3);
});

test('계단: 일곱 개를 맞혀야 오르고, 못 오르면 같은 계단에 남는다', () => {
  const state = load(memory());
  const climb = (right) => {
    state.climb.now = { n: state.climb.top + 1, a: [] };
    for (const [i, q] of STAIRS[state.climb.top].quiz.entries()) answerStair(state, i < right ? q.answer : (q.answer + 1) % 4);
  };
  climb(PASS - 1);
  assert.deepEqual([state.climb.top, state.climb.last.right, state.climb.last.passed], [0, 6, false]);
  climb(PASS);
  assert.deepEqual([state.climb.top, state.climb.last.right, state.climb.now], [1, 7, null]);
});

test('계단 기록: 첫 점수로 누적 점수를 세고, 오답 체크를 마쳐야 다시 도전한다', () => {
  const state = load(memory());
  const climb = (right) => {
    state.climb.now = { n: state.climb.top + 1, a: [] };
    for (const [i, q] of STAIRS[state.climb.top].quiz.entries()) answerStair(state, i < right ? q.answer : (q.answer + 1) % 4);
  };
  climb(6);
  assert.ok(mustReview(state));
  assert.deepEqual(state.climb.last.left, [6, 7, 8, 9]);
  state.climb.last.left = [];
  assert.ok(!mustReview(state));
  climb(10); climb(7);
  assert.ok(!mustReview(state));
  const { first, best, worst, once, tries } = recordOf(state, 1);
  assert.deepEqual([first, best, worst, once, tries.length], [60, 100, 60, false, 2]);
  assert.equal(recordOf(state, 3), null);
  assert.deepEqual(totals(state), { score: 130, once: 1, tries: 3 });
  // 로그인하면 서버가 채점한 기록만 점수가 된다
  assert.deepEqual(totals(state, true), { score: 0, once: 0, tries: 0 });
  state.climb.now = { id: 'x', n: 1, items: [], a: [] };
  gradeStair(state, { n: 1, right: 8, left: [1, 2], a: [], at: 9, fair: true });
  assert.deepEqual([totals(state, true).score, state.climb.top, state.climb.last.again], [80, 2, true]);
  useServerLog(state, [[1, 9, 8, 2]]);
  assert.deepEqual([totals(state, true).score, state.log.length], [0, 4]);
  const other = load(memory()); other.log = [[1, 3, 5]]; other.climb.top = 1;
  const m = merge(state, other);
  assert.equal(m.log.length, 5);
  assert.equal(recordOf(m, 1).first, 30);
  assert.deepEqual(merge(m, other).log, m.log);
});

test('합치기: 두 기기의 기록이 모두 남고, 같은 대결의 돈은 한 번만 센다', () => {
  const device = (u) => { const s = load(memory()); s.me.u = u; return s; };
  const a = device('aaaaaa'); const b = device('cccccc');
  const won = match({ z: 'share' });
  recordMatch(a, won, 'A', 1); recordMatch(b, won, 'A', 1);
  recordMatch(b, match({ c: 'other001', A: player('cccccc'), z: 'take' }), 'A', 2);
  Object.assign(a.me, { n: '지우', c: 'w', at: 5 }); Object.assign(b.me, { n: '서준', c: 'm', at: 9 });
  Object.assign(a.climb, { top: 7, at: 9 }); Object.assign(b.climb, { top: 3, now: { n: 4, a: [1] }, at: 10 });
  finishPlay(a, 1, { a: right, t: [1, 1, 1], p: 0 }); finishPlay(b, 2, { a: right, t: [1, 1, 1], p: 0 });
  const m = merge(a, b);
  assert.deepEqual([m.me.u, m.me.n, m.me.c, m.me.coins, m.me.karma, m.me.last], ['aaaaaa', '서준', 'm', 150, 0, 'take']);
  assert.deepEqual([m.climb.top, m.climb.now, Object.keys(m.plays), Object.keys(m.matches).length], [7, null, ['1', '2'], 2]);
  assert.equal(roleIn(m, match({ A: player('cccccc') })), 'A');
  assert.deepEqual(merge(m, b), m);
  assert.deepEqual(merge(m, load(memory())).me, m.me);
});

test('앱: 인터넷 없이 여는 파일 목록과 아이콘이 실제 파일과 같다', () => {
  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const files = readdirSync(new URL('../game/', import.meta.url), { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && !f.name.endsWith('.md')).map((f) => `${f.parentPath}/${f.name}`.replace(/^.*\/game\//, 'game/').replace(/\/+/g, '/'));
  const listed = [...read('sw.js').matchAll(/^ {2}'(game\/[^']+)',$/gm)].map((m) => m[1]);
  assert.deepEqual(listed.sort(), files.sort());
  for (const icon of JSON.parse(read('manifest.webmanifest')).icons) assert.ok(files.includes(icon.src));
});

test('예전 저장 기록에 없던 항목은 기본값으로 채운다', () => {
  const saved = { me: { u: 'abcdefg' }, climb: { top: 5, now: null, last: null } };
  const state = load({ getItem: () => JSON.stringify(saved) });
  assert.deepEqual(state.climb, { top: 5, now: null, last: null, held: {}, at: 0 });
});

test('계단: 위로 갈수록 어려운 구간이고, 다섯 시대가 차례로 나온다', () => {
  assert.deepEqual([1, 10, 11, 30, 31, 50, 51, 71, 101, 201, 501, 701, 901, 1000].map((n) => tierOf(n)[1]),
    ['몸풀기', '몸풀기', '할 만함', '할 만함', '아직 괜찮음', '아직 괜찮음', '좀 어려움', '오~', '뭐고 이게?', '학사', '석사', '박사', '신의 경지', '신의 경지']);
  STAIRS.forEach((s, i) => assert.equal(s.level, tierOf(i + 1)[1]));
  for (let i = 0; i < STAIRS.length; i += 5) assert.equal(new Set(STAIRS.slice(i, i + 5).map((s) => s.era)).size, 5);
});
