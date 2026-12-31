import { setFor } from './content.js';
import { VERDICTS, CHARACTERS, AXES, POT, QUIZ_SECONDS, PUZZLE_SECONDS, score, winnerOf, settle, withKarma, talkTopic, countSame, isMbti } from './rules.js';
import { encode, decode, matchId, cleanText, NAME_MAX, NOTE_MAX } from './link.js';
import { load, save, fresh, newId, finishPlay, isMe, roleIn, recordMatch, answerStair, gradeStair, useServerLog, mustReview, recordOf, passedBy, totals, topicOf, logOf } from './store.js';
import { PROVIDERS, providers, loggedIn, login, finishLogin, sync, board, startStair, submitStair, checkAnswer, myAttempts, lastStair, topics, hall, isAdmin, dashboard, loadQuestions, logout, deleteAccount } from './cloud.js';
import { STAIRS, GOAL, CATS, TIERS, BADGES, badgeOf, kindOf, sizeOf, titleOf, prizeAt, prizes, need } from './stairs.js';
import { isApp, install, howTo } from './install.js';
import { person, paint, scene, coin, spot, rain } from './art.js';
import { PARTS, optionsOf, stairOf, isOpen, openedAt, nextUnlock, nameOf, placeOf, cleanWear, josa, readWear } from './wear.js';

const app = document.getElementById('app');
let state = load(localStorage);
let timer = 0;
let actions = {};

const h = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const today = () => { const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); };
const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
const persist = () => {
  if (!save(localStorage, state)) toast('이 브라우저에는 기록을 저장할 수 없어요. 창을 닫으면 사라져요.');
  clearTimeout(persist.t);
  persist.t = setTimeout(backUp, 1500);
};
/** 합친 기록을 반영한다. 문제를 푸는 중이면 화면이 쓰던 값과 어긋나므로 미루고, 첫 화면에 돌아왔을 때 다시 합친다. */
let postponed = false;
function adopt(merged) {
  const atHome = app.querySelector('.hero');
  postponed = !atHome && !app.querySelector('.account');
  if (postponed) return false;
  state = merged;
  save(localStorage, state);
  if (atHome) home();
  return true;
}
/** 로그인했으면 서버에도 저장한다. 실패해도 이 브라우저의 기록은 남아 있고 다음에 다시 올린다. */
async function backUp(fresh = false) {
  clearTimeout(persist.t);
  try { await sync(() => state, adopt, fresh === true); return true; } catch { if (!loggedIn()) toast('로그인이 풀렸어요. 다시 로그인해 주세요.'); return false; }
}
addEventListener('visibilitychange', () => { if (document.hidden && loggedIn()) backUp(); });

function toast(text) {
  const el = document.getElementById('toast');
  el.textContent = text;
  el.className = 'show';
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { el.className = ''; }, 3200);
}

/** look: 배경 이름 (styles.css의 body[data-look]) */
function show(html, acts = {}, look = 'dark') {
  clearInterval(timer);
  document.body.dataset.look = look;
  actions = acts;
  app.innerHTML = html;
  paint(app);
  scrollTo(0, 0);
  const title = app.querySelector('h1');
  if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
}
app.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (el && !el.disabled) actions[el.dataset.act]?.(el.dataset.v, el);
});
app.addEventListener('change', (e) => { if (e.target.name) actions.change?.(e.target); });
app.addEventListener('submit', (e) => { e.preventDefault(); actions.submit?.(new FormData(e.target)); });

const go = (hash) => { if (location.hash === hash || (!hash && !location.hash)) route(); else location.hash = hash; };
const goHome = () => { history.pushState(null, '', location.pathname + location.search); route(); };
const linkOf = (match) => `${location.origin}${location.pathname}#${encode(match)}`;

async function share(text, match) {
  const url = match ? linkOf(match) : location.origin + location.pathname;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ text, url }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(`${text}\n${url}`);
    toast('링크를 복사했어요. 대화방에 붙여넣으세요.');
  } catch {
    prompt('아래 링크를 복사해 보내세요.', url);
  }
}

const back = '<button class="text" data-act="home">처음으로</button>';
const track = (done, label) => `<div class="track"><span>${label}</span><i role="img" aria-label="다섯 단계 중 ${done}단계 완료">${[0, 1, 2, 3, 4].map((i) => `<b class="${i < done ? 'on' : i === done ? 'now' : ''}"></b>`).join('')}</i></div>`;
const optionButtons = (options, cls = '') => `<div class="options ${cls}">${options.map((o, i) => `<button data-act="pick" data-v="${i}">${h(o)}</button>`).join('')}</div>`;

/* ---------- MBTI 선택 ---------- */
const axisFields = (value = '') => AXES.map((x, i) => `
  <fieldset class="axis"><legend class="sr">${x.a} 또는 ${x.b}</legend>
    ${[[x.a, x.aText], [x.b, x.bText]].map(([c, t]) => `<label><input type="radio" name="x${i}" value="${c}" ${value[i] === c ? 'checked' : ''}><span><b>${c}</b>${t}</span></label>`).join('')}
  </fieldset>`).join('');
const readAxes = (data) => { const m = [0, 1, 2, 3].map((i) => data.get(`x${i}`) ?? '').join(''); return isMbti(m) ? m : ''; };

function choose(next) {
  show(`<h1 class="center">누구로 오를까요</h1><div class="looks">${Object.entries(CHARACTERS).map(([c, name]) => `<button data-act="look" data-v="${c}" aria-label="${name}자 캐릭터"${state.me.c === c ? ' aria-pressed="true"' : ''}>${person({ c, o: state.me.o }, 'l')}</button>`).join('')}</div>
    <p class="sub center">나중에 내 정보에서 바꿀 수 있어요</p>`, {
    look(c) { Object.assign(state.me, { c, at: Date.now() }); persist(); next(); },
  }, 'gate');
}

function profile(next) {
  show(`<div class="portrait">${scene(state.me.o)}${person(state.me, 'l')}</div><h1>당신은 누구입니까</h1>
    <div class="duo"><button data-act="wear">꾸미기</button><button data-act="look">남녀 바꾸기</button></div>
    <form>
      <label class="field">별명<input name="n" maxlength="${NAME_MAX}" required autocomplete="off" value="${h(state.me.n)}" placeholder="친구가 알아볼 이름"></label>
      <h2>나의 MBTI</h2>
      <p class="sub">친구가 내 성향을 맞혀요. 재미로 보는 성향이고, 점수에는 영향이 없어요.</p>
      ${axisFields(state.me.m)}
      <button class="main">저장</button>
      <button type="button" class="text" data-act="skip">MBTI는 비공개로 하기</button>
    </form>`, {
    submit(data) { finish(data, readAxes(data), true); },
    skip() { finish(new FormData(app.querySelector('form')), '', false); },
    look() { choose(() => profile(next)); },
    wear() { wardrobe(() => profile(next)); },
  });
  function finish(data, m, needMbti) {
    const n = cleanText(data.get('n'), NAME_MAX);
    if (!n) return toast('별명을 적어 주세요.');
    if (needMbti && !m) return toast('네 줄을 모두 고르거나 비공개를 눌러 주세요.');
    Object.assign(state.me, { n, m, at: Date.now() });
    persist();
    next();
  }
}
const withLook = (next) => (state.me.c ? next() : choose(next));
const withProfile = (next) => withLook(() => (state.me.n ? next() : profile(next)));

/* ---------- 꾸미기 ---------- */
/** 옷 하나를 입어 본 작은 그림. 모자와 물건에 가리지 않게, 고르는 부위만 보여 준다. */
function sample(part, i, dim) {
  if (part === 5) return scene([0, 0, 0, 0, 0, i], dim);
  const o = state.me.o.map((v, p) => (p === part ? i : p > 2 ? 0 : v));
  return person({ ...state.me, o }, ['i', 'body', 'body', 'i', 'wide'][part], dim);
}

/** at: 펼친 부위, note: 적은 글에 대한 답, text: 적은 글 */
function wardrobe(next, at = 0, note = '', text = '') {
  const { me, climb } = state;
  const again = (part, message = '', typed = '') => wardrobe(next, part, message, typed);
  const put = (wear) => {
    Object.assign(me, { o: me.o.map((v, p) => wear[p] ?? v), at: Date.now() });
    persist();
  };
  const upcoming = nextUnlock(climb);
  const scroll = scrollY;
  show(`<div class="mirror">${scene(me.o)}${person(me, 'full')}<h1>캐릭터 꾸미기</h1></div>
    <form class="say"><label class="sr" for="say">입고 싶은 옷과 배경을 글로 적기</label><input id="say" name="say" maxlength="60" autocomplete="off" enterkeyhint="done" value="${h(text)}" placeholder="예: 궁궐 앞, 붉은 도포"><button class="second">입기</button></form>
    <p class="note" role="status">${note || (upcoming ? `${upcoming[0]}계단에 오르면 ${h(josa(nameOf(upcoming[1], upcoming[2], me.c), '이', '가'))} 열려요.` : '모두 열었어요.')}</p>
    <div class="tabs">${PARTS.map((p, i) => `<button data-act="tab" data-v="${i}" aria-pressed="${i === at}">${p.name}</button>`).join('')}</div>
    <div class="closet">${optionsOf(at, me.c).map((x, i) => {
      const open = isOpen(climb, at, i);
      return `<button data-act="put" data-v="${i}" aria-pressed="${me.o[at] === i}"${open ? '' : ' class="shut"'}>${sample(at, i, !open)}<b>${x.name}</b>${open ? '' : `<small>${stairOf(at, i)}계단</small>`}</button>`;
    }).join('')}</div>
    <button class="main" data-act="done">다 입었어요</button>`, {
    tab(i) { again(Number(i)); },
    put(v) {
      const i = Number(v);
      if (!isOpen(climb, at, i)) return toast(`${josa(nameOf(at, i, me.c), '은', '는')} ${stairOf(at, i)}계단에 오르면 열려요.`);
      put({ [at]: i });
      return again(at);
    },
    submit(data) {
      const said = cleanText(data.get('say'), 60);
      if (!said) return toast('옷이나 배경을 적어 주세요.');
      const { wear, unknown } = readWear(said, me.c);
      const all = Object.entries(wear).map(([part, i]) => [Number(part), i]);
      const open = all.filter(([part, i]) => isOpen(climb, part, i));
      const shut = all.filter(([part, i]) => !isOpen(climb, part, i));
      put(Object.fromEntries(open));
      const place = open.find(([part]) => part === 5);
      const worn = open.filter(([part, i]) => part !== 5 && (i || part < 3)).map(([part, i]) => nameOf(part, i, me.c));
      const lines = [
        worn.length ? `${worn.join(', ')} 차림이에요.` : open.some(([part]) => part !== 5) ? '벗었어요.' : '',
        place ? `배경은 ${nameOf(5, place[1], me.c)}.` : '',
        ...shut.map(([part, i]) => `${josa(nameOf(part, i, me.c), '은', '는')} ${stairOf(part, i)}계단에 오르면 열려요.`),
        unknown.length ? `${josa(unknown.join(', '), '은', '는')} 아직 없어요.` : '',
        all.length || unknown.length ? '' : '아는 옷이나 배경을 찾지 못했어요. 아래에서 골라 보세요.',
      ];
      return again((open[0] ?? shut[0] ?? [at])[0], h(lines.filter(Boolean).join(' ')), said);
    },
    done: next,
  }, 'dark');
  scrollTo(0, scroll);
}

/* ---------- 처음 화면 ---------- */
const karmaBar = (k) => `<div class="karma"><span>업</span><i role="img" aria-label="업 ${k}, 범위 −10에서 10">${Array.from({ length: 21 }, (_, i) => `<b class="${i - 10 === k ? 'at' : (i - 10) * k > 0 && Math.abs(i - 10) < Math.abs(k) ? 'on' : i === 10 ? 'zero' : ''}"></b>`).join('')}</i><span>${signed(k)}</span></div>`;

function home() {
  const { me } = state;
  const day = today();
  const play = state.plays[day];
  const { climb } = state;
  const next = STAIRS[climb.top];
  const mood = [titleOf(climb.top), climb.combo > 2 ? `연속 정답 ${climb.combo}` : ''].filter(Boolean).join(' · ');
  const duel = play ? '친구에게 도전장 보내기' : state.drafts[day] ? '친구 대결 이어서 하기' : '오늘의 친구 대결';
  const cta = `<p class="climbed"><b>${climb.top}</b> / ${GOAL.toLocaleString()}계단</p>${mood ? `<p class="mood">${mood}</p>` : ''}
    ${next ? `<button class="main" data-act="climb">${paused() ? (paused().a.length === (paused().items ?? STAIRS[climb.top].quiz).length ? '채점 받기' : '이어서 오르기') : mustReview(state) ? '오답 체크하기' : nextLabel()}</button><p class="sub center">${next.era}</p>`
    : `<div class="next">${allClimbed()}</div>`}
    ${providers.length ? '<button class="second" data-act="topics">분야별 지식 대결</button><p class="sub center">세계사, 가요·아이돌</p>' : ''}
    <button class="second" data-act="start">${duel}</button><p class="sub center">${play ? `오늘 점수 ${score(day, play)}점` : setFor(day).era ? `오늘의 문제: ${setFor(day).era}` : '질문 셋, 수수께끼 하나'}</p>`;
  const recent = Object.entries(state.matches).sort((x, y) => y[1].at - x[1].at).slice(0, 10);
  show(`<div class="hero"><img class="place" src="game/img/${placeOf(me.o).file}.png" alt=""><canvas width="195" height="270" aria-hidden="true"></canvas><h1>오늘<br>한 판</h1><p class="motto">역사를 잊은 민족에게<br>미래는 없다</p></div>
    ${me.n ? `<button class="me" data-act="profile" aria-label="${h(me.n)}, 내 정보 수정">${person(me, 'i')}<span>${h(me.n)}</span><span>${(me.coins + prizes(climb.top)).toLocaleString()}냥</span><span>${me.streak}일째</span></button>${karmaBar(me.karma)}` : ''}
    ${cta}
    <div class="duo"><button data-act="records">내 계단 기록</button>${providers.length ? '<button data-act="rank">전체 랭킹</button>' : ''}</div>
    ${providers.length ? `<p class="center"><button class="text" data-act="account">${loggedIn() ? '기록 저장 중 · 계정 관리' : '로그인하고 기록 저장하기'}</button></p>` : ''}
    ${me.c ? `<button class="dress" data-act="wear">${person(me, 'i')}<span>캐릭터 꾸미기</span><small>${nextUnlock(climb) ? `다음 ${nextUnlock(climb)[1] === 5 ? '배경' : '옷'} ${nextUnlock(climb)[0]}계단` : '모두 열림'}</small></button>` : ''}
    <div class="duo">${isApp() ? '' : '<button data-act="install">홈 화면에 추가하기</button>'}<button data-act="invite">공유하기</button></div>
    <p class="sub center"><a href="game/privacy.html">개인정보 처리방침</a> · <a href="game/terms.html">이용약관</a></p>
    <details><summary>천 계단 규칙</summary>
      <p>아이돌, 방송, 음식, 스포츠, 과학, 역사, 넌센스까지 여덟 분야가 섞여 나와요. <b>계단마다 ${sizeOf(1)}문제, ${need(sizeOf(1))}문제를 맞히면 한 계단 올라요.</b> 시간제한은 없고, 못 오르면 몇 번이든 다시 풀 수 있어요.</p>
      <p>백 계단마다 <b>보스 퀴즈</b>(${sizeOf(100)}문제 중 ${need(sizeOf(100))}문제)가 있고, 넘으면 새 칭호를 받아요. 그 사이 쉰 번째 계단은 조금 더 어려운 특별 도전이에요.</p>
      <ul class="tiers">${TIERS.map(([last, name], i) => `<li><span>${((TIERS[i - 1]?.[0] ?? 0) + 1).toLocaleString()}~${last.toLocaleString()}계단</span><b>${name}</b></li>`).join('')}</ul>
      <p>열 계단마다 엽전을 받고, 옷과 배경도 하나씩 열려요. 첫 도전에 맞힌 문제는 분야별 배지와 연속 정답으로 쌓여요.</p>
      <p>맞힌 문제는 해설이 나와요. 틀린 문제는 오답 체크에서 답을 직접 찾아요. 못 오른 계단은 오답 체크를 마치면 다시 도전할 수 있어요.</p>
      <p>누적 점수는 통과한 계단에서 첫 도전에 맞힌 문제마다 10점씩이에요. 다시 풀어 얻은 점수는 더하지 않아요.</p>
      <p>로그인하면 서버가 채점하고, 그 점수만 전체 랭킹에 올라가요. 로그인하지 않으면 연습이에요.</p>
    </details>
    <details><summary>친구 대결 규칙</summary>
      <p>대결마다 엽전 ${POT}냥이 걸려요. <b>이긴 사람이 어떻게 나눌지 정해요.</b></p>
      <table><thead><tr><th>결정</th><th>승자 : 패자</th><th>승자의 업</th></tr></thead><tbody>
      ${Object.values(VERDICTS).map((v) => `<tr><td>${v.name}</td><td>${v.win} : ${v.lose}</td><td>${signed(v.karma)}</td></tr>`).join('')}</tbody></table>
      <p>업은 다음 대결부터 돌아와요. 업 1점마다 내가 받는 돈이 5%씩 늘거나 줄어요. 업은 −10에서 +10까지예요.</p>
    </details>
    ${recent.length ? `<section><h2>지난 대결</h2><ul class="history">${recent.map(([mid, e]) => {
      const w = winnerOf(e.match); const foe = e.role === 'A' ? e.match.B : e.match.A;
      const status = w !== 'tie' && !e.match.z ? (w === e.role ? '판결할 차례' : '판결 대기') : `+${settle(e.match)[e.role].coins}냥`;
      return `<li><button data-act="open" data-v="${mid}">${person(foe, 'i')}<span>${h(foe.n)}</span><span>${w === 'tie' ? '무승부' : w === e.role ? '승' : '패'}</span><span>${status}</span></button></li>`;
    }).join('')}</ul></section>` : ''}`, {
    account,
    async install() { if (!(await install())) addHelp(); },
    invite() { share('아이돌부터 넌센스까지 천 계단 퀴즈, 오늘 한 판! 몇 계단까지 오를 수 있어?'); },
    climb() { withLook(() => stair()); },
    wear() { wardrobe(goHome); },
    start() { withProfile(() => run(day, null)); },
    profile() { profile(home); },
    open(mid) { go(`#${encode(state.matches[mid].match)}`); },
    records() { records(); },
    topics() { topicPage(); },
    rank() { ranking(); },
  }, 'home');
  if (!next && providers.length) openMore();
  if (joined()) standing().then((s) => { const b = app.querySelector('.hero ~ .duo [data-act=rank]'); if (s && b) b.textContent = `전체 랭킹 ${s.mine.place}위`; });
  if (placeOf(me.o).rain) timer = rain(app.querySelector('.hero canvas'));
  if (postponed && loggedIn()) { postponed = false; backUp(true); }
}

function addHelp() {
  const [why, ...steps] = howTo();
  show(`<h1>홈 화면에 추가하기</h1><p>${why}</p><section class="paper"><ol>${steps.map((x) => `<li>${x}</li>`).join('')}</ol></section>
    <p class="sub">이미 추가했다면 홈 화면이나 앱 목록에서 '오늘 한 판'을 찾아보세요.</p>${/iPhone|iPad|Macintosh/.test(navigator.userAgent) && providers.length ? '<p class="sub">추가한 앱은 기록이 따로 시작돼요. 먼저 로그인해 저장하고, 앱에서 다시 로그인하면 이어서 할 수 있어요.</p>' : ''}${back}`, { home: goHome });
}

/* ---------- 로그인 ---------- */
/** 운영자 현황판. 운영자인지와 보여 줄 내용은 모두 서버가 정한다. */
async function admin() {
  show(`<h1>운영 현황</h1><p class="sub wait">불러오고 있어요.</p>${back}`, { home: goHome });
  const waiting = app.querySelector('.wait');
  let d;
  try { d = await dashboard(); } catch { /* 아래에서 안내 */ }
  if (!waiting.isConnected) return;
  if (!d) { waiting.textContent = '현황을 불러오지 못했어요. 운영자 계정인지, 인터넷이 연결됐는지 확인해 주세요.'; return; }
  const num = (n) => Number(n).toLocaleString();
  const day = (s) => s.slice(5).replace('-', '.');
  const who = (name) => h(name ?? '별명 없음');
  const table = (head, rows) => (rows.length ? `<div class="wide"><table><thead><tr>${head.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x) => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '<p class="sub">아직 기록이 없어요.</p>');
  show(`<h1>운영 현황</h1><p class="sub">${when(Date.now())} 기준 · 운영자만 볼 수 있어요</p>
    <dl class="stats">${[['로그인한 사람', d.users, `오늘 ${num(d.joined)}명 새로`], ['최근 7일 가입', d.week, '오늘 포함'], ['오늘 푼 사람', d.active, `모두 ${num(d.players)}명`], ['오늘 도전', d.triesToday, `모두 ${num(d.tries)}번`], ['랭킹 참가', d.ranked, '참가를 누른 사람'], ['통과율', d.tries ? `${Math.round((d.passed / d.tries) * 100)}%` : '-', `너무 빨리 푼 도전 ${num(d.fast)}번`]]
      .map(([label, value, note]) => `<div><dt>${label}</dt><dd>${typeof value === 'number' ? num(value) : value}</dd><small>${note}</small></div>`).join('')}</dl>
    <button class="second" data-act="again">새로 고침</button>
    <label class="file">문제 파일 올리기<input type="file" name="questions" accept=".json,application/json"></label><p class="sub upload" role="status">문제를 바꿀 때만 써요. 받은 점수는 그대로 남아요.</p>
    <h2>날짜별</h2>${table(['날짜', '가입', '푼 사람', '도전'], d.days.map(([date, ...n]) => [day(date), ...n.map(num)]))}
    <h2>분야별</h2>${table(['분야', '사람', '도전', '통과'], d.topics.map(([name, ...n]) => [h(name), ...n.map(num)]))}
    <h2>가입한 사람 <small>최근 50명</small></h2>${table(['별명', '가입', '마지막 로그인', '통과', '도전', '랭킹'], d.people.map((p) => [who(p.name), when(p.joined), p.login ? when(p.login) : '-', num(p.stairs), num(p.tries), p.ranked ? '참가' : '-']))}
    <h2>도전 기록 <small>최근 50번</small></h2>${table(['시각', '별명', '계단', '점수'], d.log.map((x) => [when(x.at), who(x.name), h(nameOfStair({ n: x.stair, ...x })), `${x.score}${x.fair ? '' : ' (너무 빠름)'}`]))}
    <p class="sub">로그인하지 않고 즐기는 사람은 기록이 서버에 오지 않아 세지 못해요.</p>${back}`, { again: admin, change: uploadQuestions, home: goHome });
}
/** 문제 파일(tools/make_questions.mjs가 만든 JSON)을 마흔 계단씩 나누어 올린다. 멈추면 같은 파일을 다시 올리면 된다. */
async function uploadQuestions(input) {
  const note = app.querySelector('.upload');
  const file = input.files[0];
  if (!file) return;
  input.disabled = true;
  let done = 0;
  let sum = 0;
  let all = 0;
  try {
    const { topics: names, stairs } = JSON.parse(await file.text());
    if (!stairs?.length) throw new Error('empty');
    all = stairs.length;
    while (done < all) {
      note.textContent = `올리고 있어요. ${done} / ${all}계단. 이 화면을 닫지 마세요.`;
      sum += await loadQuestions({ topics: names, stairs: stairs.slice(done, done + 40) });
      done += 40;
    }
    topicList = null;
    note.textContent = `모두 올렸어요. ${all.toLocaleString()}계단, ${sum.toLocaleString()}문제.`;
  } catch {
    note.textContent = all ? `${done}계단까지 올리고 멈췄어요. 같은 파일을 다시 올려 주세요.` : '문제 파일이 아니에요. 받은 파일을 그대로 골라 주세요.';
  }
  input.disabled = false;
  input.value = '';
}
let adminIs = null;
/** 운영자에게만 메뉴를 보인다. */
async function adminMenu() {
  const slot = app.querySelector('.admin-slot');
  if (!slot) return;
  try { adminIs ??= await isAdmin(); } catch { return; }
  if (adminIs && slot.isConnected) slot.innerHTML = '<button class="second" data-act="admin">운영 현황 보기</button>';
}

function account() {
  if (loggedIn()) {
    setTimeout(adminMenu);
    return show(`<h1 class="account">내 기록</h1><p>${state.climb.top}계단까지 오른 기록이 내 계정에 저장돼요. 다른 기기에서 로그인해도 이어서 오를 수 있어요.</p>
      <button class="main" data-act="save">지금 저장하기</button>
      <div class="admin-slot"></div>
      <button class="second" data-act="out">로그아웃</button>
      <p class="sub">로그아웃하면 저장을 마친 뒤 이 기기의 기록을 비워요. 다시 로그인하면 돌아와요.</p>
      <p><a href="game/privacy.html">개인정보 처리방침</a></p>
      <button class="text" data-act="remove">계정과 기록 모두 지우기</button><br>${back}`, {
      admin,
      async save() { toast(await backUp() ? '저장했어요.' : '저장하지 못했어요. 인터넷 연결을 확인해 주세요.'); },
      async out() {
        if (!(await backUp())) return toast('기록을 저장하지 못해서 로그아웃하지 않았어요. 잠시 뒤 다시 해 주세요.');
        await logout();
        adminIs = null;
        clearHere('로그아웃했어요.');
      },
      async remove() {
        if (!confirm('계정과 저장된 기록을 모두 지울까요? 되돌릴 수 없어요.')) return;
        try { await deleteAccount(); adminIs = null; clearHere('모두 지웠어요.'); } catch { toast('지우지 못했어요. 잠시 뒤 다시 해 주세요.'); }
      },
      home: goHome,
    });
  }
  // 구글은 카카오톡 같은 앱 안의 브라우저에서 로그인을 막는다.
  const inApp = /KAKAOTALK|Instagram|FBAN|FBAV|Line\/|NAVER\(inapp/i.test(navigator.userAgent);
  const usable = providers.filter((p) => p !== 'google' || !inApp);
  return show(`<h1>기록 저장하기</h1><p>로그인하면 오른 계단과 대결 기록을 잃지 않고, 다른 기기에서도 이어서 할 수 있어요.</p>
    <section class="paper"><h2>저장하는 정보</h2><p>로그인 계정의 번호, 이메일, 이름, 사진 주소와 게임 기록(별명, 캐릭터, MBTI, 답, 점수, 도전 기록, 대결한 친구의 별명과 답)이에요. 기록 저장에만 쓰고, 언제든 직접 지울 수 있어요.</p>
      <p><a href="game/privacy.html">개인정보 처리방침</a></p></section>
    <label class="agree"><input type="checkbox" name="agree"><span>만 14세 이상이고, 위 정보를 저장하는 데 동의해요</span></label>
    ${usable.map((p) => `<button class="main ${p}" data-act="login" data-v="${p}">${PROVIDERS[p]}로 로그인</button>`).join('')}
    ${usable.length < providers.length ? `<p class="sub">구글 로그인은 앱 안에서 열린 화면에서는 할 수 없어요. 메뉴에서 '다른 브라우저로 열기'를 눌러 주세요.</p>` : ''}${back}`, {
    login(p) {
      if (!app.querySelector('[name=agree]').checked) return toast('만 14세 이상인지 확인하고 동의해 주세요.');
      login(p);
    },
    home: goHome,
  });
}
function clearHere(message) {
  clearTimeout(persist.t);
  state = fresh();
  save(localStorage, state);
  goHome();
  toast(message);
}

/* ---------- 천 계단 ---------- */
const searchFor = (q) => `https://search.naver.com/search.naver?query=${encodeURIComponent(q.text.replace(/[〈〉《》?"]/g, ' ').trim())}`;
const lookUp = (items) => `<section><h2>궁금하면 찾아보세요</h2><ul class="look">${items.map((q) => `<li><a href="${searchFor(q)}" target="_blank" rel="noopener noreferrer">${h(q.text)}</a></li>`).join('')}</ul></section>`;
/** 맞힌 문제의 답과 해설. 틀린 문제는 오답 체크로 답을 찾은 뒤에 보여 준다. */
function learned({ items, a, left, why = [], found = {} }) {
  const known = items.map((q, i) => ({ q, right: q.options[found[i] ?? a[i]], why: q.why ?? why?.[i], hide: left.includes(i) })).filter((x) => !x.hide);
  if (!known.length) return '';
  return `<section><h2>알고 보면</h2><ul class="learned">${known.map((x) => `<li><a href="${searchFor(x.q)}" target="_blank" rel="noopener noreferrer">${h(x.q.text)}</a><b>${h(x.right)}</b>${x.why ? `<p>${h(x.why)}</p>` : ''}</li>`).join('')}</ul></section>`;
}

/** 다시 도전할 때는 자리를 외워서 맞히지 못하게 보기 순서를 바꾼다. 값은 원래 보기 번호 그대로다. */
const mixed = (options, i, tries) => { const by = (tries * (1 + (i % 3))) % 4; const all = options.map((o, k) => [o, k]); return [...all.slice(by), ...all.slice(0, by)]; };
const mixedButtons = (options, i, tries) => `<div class="options">${mixed(options, i, tries).map(([o, k]) => `<button data-act="pick" data-v="${k}">${h(o)}</button>`).join('')}</div>`;

const teachers = ['세종대왕', '정약용', '황희 정승', '신사임당'];
function teacher(index) {
  const id = index % teachers.length;
  return `<div class="host teacher t${id}"><span>${teachers[id]}</span></div>`;
}

/** 멈춰 둔 계단 */
const paused = () => { const { now, held, top } = state.climb; return now && topicOf(now.n) === 1 ? now : held[top + 1]; };
/** 다음 계단 버튼에 쓸 글 */
function nextLabel(n = state.climb.top + 1) {
  return `${n}계단 ${kindOf(n) ? `${kindOf(n)} ` : ''}${recordOf(state, n, loggedIn()) ? '재도전' : kindOf(n) ? '' : '오르기'}`.trim();
}
/** 계단 이름. 천 계단 말고는 단계와 난이도로 부른다. */
const nameOfStair = ({ n, era, level }) => (topicOf(n) === 1 ? `${n}계단` : `${era} ${level}`);

const allClimbed = () => (state.climb.top >= GOAL ? '<p class="paper"><b>1,000계단을 모두 올랐어요.</b> 이제 당신이 퀴즈 마스터예요.</p>' : `<p class="paper">지금 열린 ${state.climb.top}계단을 모두 올랐어요. 다음 계단은 준비하고 있어요.</p>`);
/** 게임 파일에 없는 계단은 정답이 서버에만 있다. 새 계단이 열렸으면 첫 화면에 버튼을 보여 준다. */
async function openMore() {
  const box = app.querySelector('.next');
  const last = await lastStair().catch(() => 0);
  if (last <= state.climb.top || !box.isConnected) return;
  box.innerHTML = loggedIn() ? `<button class="main" data-act="climb">${nextLabel()}</button>`
    : `<p class="paper">${STAIRS.length + 1}계단부터는 로그인하고 올라요.</p><button class="main" data-act="account">로그인하고 이어서 오르기</button>`;
}

/** 계단을 오른다. n이 없으면 천 계단의 다음 계단. 로그인했으면 서버에서 문제를 받고, 아니면 게임 파일의 문제로 연습한다. */
async function stair(n) {
  // 로그인하기 전에 풀던 것은 서버가 채점할 수 없으므로 새로 시작한다.
  if (state.climb.now && loggedIn() && !state.climb.now.id && !state.climb.now.practice) state.climb.now = null;
  const { now, held, top } = state.climb;
  const want = n ?? paused()?.n ?? top + 1;
  if (now && now.n !== want) { held[now.n] = now; state.climb.now = null; }
  if (!state.climb.now && held[want]) { state.climb.now = held[want]; delete held[want]; }
  if (state.climb.now) return play();
  if (!n && mustReview(state)) return review();
  if (!loggedIn()) return STAIRS[want - 1] ? begin({ n: want }) : home();
  show(`<h1>${topicOf(want) === 1 ? `${want}계단` : '지식 대결'}</h1><p class="sub wait">문제를 받고 있어요.</p>${back}`, { home: goHome });
  const waiting = app.querySelector('.wait');
  let got;
  try {
    got = await startStair(want);
    // 오른 계단이 아직 서버에 저장되지 않았을 수 있다.
    if (got.state === 'locked' && await backUp()) got = await startStair(want);
  } catch { return waiting.isConnected && noServer(want, n); }
  if (!waiting.isConnected) return undefined;
  const { climb } = state;
  if (got.state === 'open') return begin(got);
  if (got.state === 'review') {
    climb.last = { ...got, passed: false, wrong: [...got.left], again: topicOf(want) === 1 && want <= climb.top };
    persist();
    return review();
  }
  if (topicOf(want) === 1 && got.state === 'passed' && want > climb.top) { climb.top = want; persist(); return stair(); }
  if (topicOf(want) === 1 && got.state === 'locked') { climb.top = got.top; persist(); }
  if (topicOf(want) === 1) goHome(); else topicPage();
  return toast({ passed: '이미 통과한 계단이에요.', locked: '앞 계단부터 올라야 해요.', slow: '도전이 너무 잦아요. 잠시 쉬었다가 다시 해 주세요.' }[got.state] ?? '다음 계단은 준비하고 있어요.');
}
function begin({ n, id, items, era, level, tries, practice }) {
  state.climb.now = { n, a: [], ...(id ? { id, items, era, level, tries } : {}), ...(practice ? { practice } : {}) };
  persist();
  play();
}
function noServer(want, n) {
  show(`<h1>문제를 받지 못했어요</h1><p>인터넷 연결을 확인하고 다시 해 주세요.</p><button class="main" data-act="retry">다시 시도하기</button>
    ${STAIRS[want - 1] ? '<button class="second" data-act="practice">연습으로 풀기</button><p class="sub">연습으로도 계단을 오를 수 있지만, 랭킹 점수는 없어요. 점수는 나중에 내 계단 기록에서 받을 수 있어요.</p>' : ''}${back}`, {
    retry() { stair(n); },
    practice() { begin({ n: want, practice: true }); },
    home: goHome,
  });
}

function play() {
  const { n, a, id, items = STAIRS[n - 1].quiz, era = STAIRS[n - 1].era, level = STAIRS[n - 1].level, practice, tries = recordOf(state, n)?.tries.length ?? 0 } = state.climb.now;
  const i = a.length;
  if (i === items.length) return grade();
  return show(`<div class="play"><div class="track"><span>${topicOf(n) === 1 ? `${n}계단` : h(level)}${practice ? ' · 연습' : tries ? ` · ${tries + 1}번째` : ''}</span><i class="ten" role="img" aria-label="${items.length}문제 중 ${i + 1}번째">${items.map((_, k) => `<b class="${k < i ? 'on' : k === i ? 'now' : ''}"></b>`).join('')}</i></div>
    ${teacher(n * 3 + i + tries)}<div class="talk"><p>${kindOf(n) ? `${kindOf(n)} · ` : ''}${h(items[i].cat ?? era)}${topicOf(n) > 1 ? '' : ` · ${h(level)}`}</p><h1>${h(items[i].text)}</h1></div>${id ? optionButtons(items[i].options) : mixedButtons(items[i].options, i, tries)}
    <button class="text" data-act="home">쉬었다 하기</button></div>`, {
    pick(v) {
      answerStair(state, Number(v));
      persist();
      if (state.climb.now) play(); else stairResult();
    },
    home: goHome,
  }, 'host');
}

/** 고른 답을 서버에 보내 채점받는다. 실패하면 답을 남겨 두고 다시 보낸다. 같은 답을 두 번 보내도 결과는 하나다. */
async function grade() {
  const { id, a } = state.climb.now;
  show(`<h1>채점하고 있어요</h1><p class="sub wait">잠시만 기다려 주세요.</p>${back}`, { home: goHome });
  const waiting = app.querySelector('.wait');
  let got = null;
  try { got = await submitStair(id, a); } catch { /* 아래에서 다시 보내기를 안내한다 */ }
  if (state.climb.now?.id !== id) return;
  if (got?.state === 'done') {
    gradeStair(state, got);
    persist();
    if (waiting.isConnected) stairResult(); else if (app.querySelector('.hero')) home();
    return;
  }
  if (got) { state.climb.now = null; persist(); if (waiting.isConnected) { goHome(); toast('이 도전을 찾지 못했어요. 다시 시작해 주세요.'); } return; }
  if (!waiting.isConnected) return;
  show(`<h1>채점하지 못했어요</h1><p>고른 답은 저장해 두었어요. ${loggedIn() ? '인터넷에 연결되면 다시 보내 주세요.' : '다시 로그인하면 채점받을 수 있어요.'}</p>
    <button class="main" data-act="${loggedIn() ? 'retry' : 'account'}">${loggedIn() ? '다시 보내기' : '로그인하기'}</button>${back}`, { retry: grade, account, home: goHome });
}

/** 오답 체크: 틀린 문제를 다시 풀어 답을 직접 찾는다. 답을 찾기 전에는 알려 주지 않는다. */
function review() {
  const { last } = state.climb;
  const { n, id, a, left, level, wrong = left, items = STAIRS[n - 1].quiz, era = STAIRS[n - 1].era } = last;
  if (!left.length) return stairResult();
  const i = left[0];
  const q = items[i];
  const at = wrong.length - left.length;
  let busy = false;
  show(`<div class="play"><div class="track"><span>오답 체크</span><i class="ten" role="img" aria-label="틀린 ${wrong.length}문제 중 ${at + 1}번째">${wrong.map((_, k) => `<b class="${k < at ? 'on' : k === at ? 'now' : ''}"></b>`).join('')}</i></div>
    ${teacher(n * 3 + at + 2)}<div class="talk"><p>${h(topicOf(n) === 1 ? `${n}계단 · ${q.cat ?? era}` : `${era} ${level}`)}</p><h1>${h(q.text)}</h1></div>${optionButtons(q.options)}
    <p class="sub center">줄을 그은 답은 틀렸어요. 답을 찾아보세요.</p><button class="text" data-act="home">쉬었다 하기</button></div>`, {
    async pick(v, el) {
      if (busy) return;
      busy = true;
      let good = Number(v) === q.answer;
      let { why = '' } = q;
      if (id) {
        try {
          const got = await checkAnswer(id, i, Number(v));
          if (got.state === 'gone') { state.climb.last = null; persist(); goHome(); toast('이 도전을 찾지 못했어요. 다시 시작해 주세요.'); return; }
          ({ good } = got);
          why = got.why ?? '';
        } catch { toast('확인하지 못했어요. 인터넷 연결을 확인해 주세요.'); busy = false; return; }
      }
      busy = false;
      if (good) {
        if (left[0] === i) left.shift();
        (last.found ??= {})[i] = Number(v);
        if (id && why) (last.why ??= [])[i] = why;
        state.climb.at = Date.now();
        persist();
      }
      if (!el.isConnected) return;
      if (!good) { el.classList.add('wrong'); el.disabled = true; return; }
      el.classList.add('right');
      reveal(true, q.options[v], why, review, `<a href="${searchFor(q)}" target="_blank" rel="noopener noreferrer">더 알아보기</a>`);
    },
    home: goHome,
  }, 'host');
  const mine = app.querySelector(`.options [data-v="${a[i]}"]`);
  mine.classList.add('wrong');
  mine.disabled = true;
  return undefined;
}

/** 이 계단에서 받은 것: 엽전, 칭호, 배지 */
function rewards(n, prize, boss, earned) {
  const list = [
    ...(prize ? [['엽전', `${prize}냥`]] : []),
    ...(boss ? [['새 칭호', titleOf(n)]] : []),
    ...earned.map(([cat, badge]) => [`${cat} 배지`, badge]),
  ];
  return list.length ? `<ul class="rewards">${list.map(([what, name]) => `<li><span>${h(what)}</span><b>${h(name)}</b></li>`).join('')}</ul>` : '';
}

function stairResult() {
  const { climb } = state;
  if (topicOf(climb.last.n) > 1) return stageResult();
  const { n, id, right, passed, left = [], items = STAIRS[n - 1].quiz, again, earned = [] } = climb.last;
  const record = recordOf(state, n, Boolean(id));
  const sum = totals(logOf(state, 1), loggedIn());
  const fast = id && record?.tries.at(-1).fast;
  const from = Math.floor((n - 1) / 10) * 10;
  const at = passed ? n : n - 1;
  const more = STAIRS[climb.top] || (climb.last.more && climb.top === n);
  const gift = passed && !again && openedAt(n, climb.old);
  const prize = passed && !again && prizeAt(n);
  const boss = prize && n % 100 === 0;
  show(`<h1 class="center">${passed ? (n === GOAL ? '천 계단을 정복했어요' : boss ? '보스 퀴즈를 넘었어요' : `${n}계단에 올랐어요`) : '아직 오르지 못했어요'}</h1>
    <div class="steps" role="img" aria-label="${GOAL}계단 중 ${climb.top}계단">${scene(state.me.o)}${at === from ? `<i class="start">${person(state.me, 'full')}</i>` : ''}${Array.from({ length: 10 }, (_, k) => `<i class="${from + k + 1 <= at ? 'on' : ''}" style="height:${20 + k * 14}px">${from + k + 1 === at ? person(state.me, 'full') : ''}</i>`).join('')}</div>
    <div class="paper tally"><strong>${right}<small> / ${items.length}</small></strong><p>정답 ${right}개 <span>오답 ${items.length - right}개</span></p></div>
    ${climb.combo > 2 && !left.length ? `<p class="combo">연속 정답 ${climb.combo}개${climb.combo === climb.best ? ' · 내 최고 기록' : ''}</p>` : ''}
    ${rewards(n, prize, boss, earned)}
    <p class="center">${passed ? `${record?.once ? '한 번에 통과했어요! ' : record ? `${record.tries.length}번 만에 통과했어요. ` : ''}누적 ${sum.score.toLocaleString()}점${loggedIn() && !id ? ' (연습은 점수가 없어요)' : ''}` : left.length ? `${items.length}문제 중 ${need(items.length)}문제를 맞히면 올라가요. 틀린 문제의 답을 찾으면 다시 도전할 수 있어요.` : '오답 체크를 마쳤어요. 이제 다시 도전하세요.'}</p>
    ${fast ? '<p class="center sub">문제마다 1초도 안 되어 푼 도전은 랭킹에서 0점이에요.</p>' : ''}
    ${passed ? '<p class="center rival" role="status"></p>' : ''}
    ${gift ? `<button class="dress gift" data-act="try">${sample(gift[1], gift[2])}<span>새로 열린 ${gift[1] === 5 ? '배경' : '옷'}<br><b>${nameOf(gift[1], gift[2], state.me.c)}</b></span><small>${gift[1] === 5 ? '바꿔 보기' : '입어 보기'}</small></button>` : ''}
    ${left.length ? `<button class="${passed ? 'second' : 'main'}" data-act="review">오답 체크 ${left.length}문제</button>` : ''}
    ${!passed && left.length ? '' : more ? `<button class="main" data-act="go">${passed ? nextLabel() : '다시 도전하기'}</button>` : allClimbed()}
    <div class="duo"><button data-act="records">내 계단 기록</button>${providers.length ? '<button data-act="rank">전체 랭킹</button>' : ''}</div>
    ${learned({ ...climb.last, items })}${back}`, {
    go() { if (!passed && again) stair(n); else stair(); },
    review,
    records() { records(n); },
    rank() { ranking(); },
    try() {
      Object.assign(state.me, { o: state.me.o.map((v, p) => (p === gift[1] ? gift[2] : v)), at: Date.now() });
      persist();
      wardrobe(goHome, gift[1]);
    },
    home: goHome,
  });
  if (passed && id && joined()) {
    const el = app.querySelector('.rival');
    backUp().then(standing).then((s) => { if (s) el.textContent = chase(s); });
  }
}

/* ---------- 분야별 지식 대결 ---------- */
let topicList = null;
let topicOn = 0;
const points = (r) => (r.passed ? `${r.first}점` : '도전 중');

/** 분야를 고르고, 단계마다 쉬움부터 어려움까지 오른다. 단계는 아무 데서나 시작할 수 있다. */
async function topicPage(id = topicOn) {
  show(`<h1>분야별 지식 대결</h1><p class="sub wait">분야를 불러오고 있어요.</p>${back}`, { home: goHome });
  const waiting = app.querySelector('.wait');
  try {
    topicList = await topics();
    if (loggedIn()) { useServerLog(state, (await myAttempts()).log); persist(); }
  } catch { if (!topicList) { waiting.textContent = '분야를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 열어 주세요.'; return; } }
  if (waiting.isConnected) topicShow(id);
}
function topicShow(id) {
  if (!topicList.length) return show(`<h1>분야별 지식 대결</h1><p class="paper">세계사와 가요·아이돌 문제를 준비하고 있어요.</p>${back}`, { home: goHome });
  const topic = topicList.find((t) => t.id === id) ?? topicList[0];
  topicOn = topic.id;
  const sum = totals(logOf(state, topic.id), true);
  const cell = ([n, level], k, row) => {
    const r = recordOf(state, n, true);
    const open = !k || recordOf(state, row[k - 1][0], true)?.passed;
    return `<button data-act="${r?.passed ? 'log' : 'go'}" data-v="${n}"${open ? '' : ' disabled'}${r?.passed ? ' class="done"' : ''}>${h(level)}<small>${r ? points(r) : open ? '도전하기' : '잠김'}</small></button>`;
  };
  return show(`<h1>분야별 지식 대결</h1>
    <div class="tabs">${topicList.map((t) => `<button data-act="tab" data-v="${t.id}" aria-pressed="${t === topic}">${h(t.name)}</button>`).join('')}</div>
    ${loggedIn() ? `<p class="topic-sum">${h(topic.name)} <b>${sum.score.toLocaleString()}점</b> · 한 번에 통과 ${sum.once}</p>` : '<p class="sub">로그인하면 도전할 수 있어요. 점수는 서버가 매겨요.</p>'}
    <ul class="stages">${topic.stages.map((g) => `<li><h2>${h(g.name)}</h2><div>${g.stairs.map(cell).join('')}</div></li>`).join('')}</ul>
    <p class="sub">자신 있는 단계부터 골라서 시작하세요. 70점을 넘기면 다음 난이도가 열리고, 첫 도전 점수가 랭킹에 올라가요.</p>
    <div class="duo"><button data-act="rank">${h(topic.name)} 랭킹</button><button data-act="invite">도전장 던지기</button></div>${back}`, {
    tab(v) { topicShow(Number(v)); },
    go(v) { if (loggedIn()) withLook(() => stair(Number(v))); else account(); },
    log(v) { stageLog(Number(v)); },
    rank() { ranking(topic.id); },
    invite() { share(sum.score ? `${topic.name} 지식 대결 ${sum.score.toLocaleString()}점! 나를 이길 수 있어?` : `${topic.name}, 누가 더 잘 아는지 겨뤄 볼래?`); },
    home: goHome,
  });
}
const findStage = (n) => { const g = topicList.flatMap((t) => t.stages).find((x) => x.stairs.some(([k]) => k === n)); return { n, era: g.name, level: g.stairs.find(([k]) => k === n)[1] }; };
function stageLog(n) {
  const r = recordOf(state, n, true);
  show(`<h1>${h(nameOfStair(findStage(n)))}</h1><table><tbody><tr><th>첫 점수</th><td>${r.first}점</td></tr><tr><th>최고 점수</th><td>${r.best}점</td></tr><tr><th>최하 점수</th><td>${r.worst}점</td></tr><tr><th>통과</th><td>${r.once ? '한 번에 통과' : `${r.tries.length}번 만에 통과`}</td></tr></tbody></table>
    <h2>도전 기록</h2><ol>${r.tries.map((t) => `<li>${t.score}점 <small>${when(t.at)}</small></li>`).join('')}</ol>
    <button class="second" data-act="topics">분야로 돌아가기</button>${back}`, { topics() { topicShow(topicOf(n)); }, home: goHome });
}
function stageResult() {
  const { last } = state.climb;
  const { n, right, passed, left, items, more } = last;
  const topic = topicOf(n);
  const record = recordOf(state, n, true);
  const sum = totals(logOf(state, topic), true);
  const name = topicList?.find((t) => t.id === topic)?.name ?? '';
  show(`<p class="center stage-name">${h(nameOfStair(last))}</p><h1 class="center">${passed ? '통과했어요' : '아쉬워요'}</h1>
    <div class="paper tally"><strong>${right * 10}점</strong><p>정답 ${right}개 <span>오답 ${items.length - right}개</span></p></div>
    <p class="center">${passed ? `${record?.once ? '한 번에 통과했어요! ' : `${record?.tries.length ?? 1}번 만에 통과했어요. `}${h(name)} 누적 ${sum.score.toLocaleString()}점` : left.length ? `70점부터 통과예요. 틀린 문제의 답을 찾으면 다시 도전할 수 있어요.` : '오답 체크를 마쳤어요. 이제 다시 도전하세요.'}</p>
    ${record?.tries.at(-1).fast ? '<p class="center sub">문제마다 1초도 안 되어 푼 도전은 랭킹에서 0점이에요.</p>' : ''}
    ${passed ? '<p class="center rival" role="status"></p>' : ''}
    ${left.length ? `<button class="${passed ? 'second' : 'main'}" data-act="review">오답 체크 ${left.length}문제</button>` : ''}
    ${passed ? (more ? '<button class="main" data-act="next">다음 난이도 도전하기</button>' : '') : left.length ? '' : '<button class="main" data-act="retry">다시 도전하기</button>'}
    <div class="duo"><button data-act="topics">다른 단계 고르기</button><button data-act="rank">랭킹 보기</button></div>
    ${learned(last)}${back}`, {
    review,
    next() { stair(n + 1); },
    retry() { stair(n); },
    topics() { topicPage(topic); },
    rank() { ranking(topic); },
    home: goHome,
  });
  if (passed && joined()) {
    const el = app.querySelector('.rival');
    standing(topic).then((s) => { if (s) el.textContent = chase(s, name); });
  }
}

/* ---------- 기록과 랭킹 ---------- */
const when = (at) => new Date(at).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** 내 계단 기록. 로그인했으면 서버가 채점한 기록을 받아서 보여 준다. */
async function records(n) {
  if (!loggedIn()) return recordPage(n);
  show(`<h1>내 계단 기록</h1><p class="sub wait">기록을 불러오고 있어요.</p>${back}`, { home: goHome });
  const waiting = app.querySelector('.wait');
  let ok = true;
  try {
    const got = await myAttempts();
    useServerLog(state, got.log);
    state.climb.top = Math.max(state.climb.top, got.top);
    persist();
  } catch { ok = false; }
  if (!waiting.isConnected) return undefined;
  if (!ok) toast('서버의 기록을 받지 못해서 이 기기의 기록을 보여 드려요.');
  return recordPage(n);
}

/** 계단마다 첫 점수, 최고와 최하 점수, 도전 기록을 열 계단씩 보여 준다. */
function recordPage(n = Math.max(1, state.climb.top)) {
  const graded = loggedIn();
  const { top } = state.climb;
  const from = Math.floor((n - 1) / 10) * 10;
  const own = logOf(state, 1);
  const sum = totals(own, graded);
  const all = own.log.filter((x) => !graded || x[3]).map((x) => (x[3] === 2 ? 0 : x[1] * 10));
  const tried = recordOf(state, top + 1, graded) ? top + 1 : top;
  const upTo = (k) => totals({ log: own.log.filter((x) => x[0] <= k) }, graded).score.toLocaleString();
  const rows = Array.from({ length: 10 }, (_, k) => from + k + 1).filter((k) => k <= tried).map((k) => {
    const r = recordOf(state, k, graded);
    const take = graded && k <= top && !r?.passed ? `<button class="text" data-act="take" data-v="${k}">${r ? '다시 도전하기' : '점수 받기'}</button>` : '';
    if (!r) return `<li><p class="none"><span>${k}계단 · ${graded ? '연습으로 통과, 점수 없음' : '남은 기록 없음'}</span>${take}</p></li>`;
    const how = !r.passed ? '도전 중' : r.once ? '한 번에 통과' : `${r.tries.length}번 만에 통과`;
    return `<li><details><summary><b>${k}계단</b><span class="${r.once ? 'once' : ''}">${how}</span><small>첫 ${r.first} · 최고 ${r.best} · 최하 ${r.worst}${r.passed ? ` · 누적 ${upTo(k)}` : ''}</small></summary>
      <ol>${r.tries.map((t) => `<li>${t.score}점 <small>${when(t.at)}</small></li>`).join('')}</ol>${take}</details></li>`;
  });
  show(`<h1>내 계단 기록</h1>
    <div class="paper tally"><strong>${sum.score.toLocaleString()}점</strong><p>누적 점수</p></div>
    <table><tbody><tr><th>오른 계단</th><td>${top}계단</td></tr>${titleOf(top) ? `<tr><th>칭호</th><td>${titleOf(top)}</td></tr>` : ''}<tr><th>연속 정답 최고</th><td>${state.climb.best}개</td></tr><tr><th>한 번에 통과</th><td>${sum.once}계단</td></tr><tr><th>도전 횟수</th><td>${all.length}번</td></tr>
      <tr><th>최고 점수</th><td>${all.length ? `${Math.max(...all)}점` : '없음'}</td></tr><tr><th>최하 점수</th><td>${all.length ? `${Math.min(...all)}점` : '없음'}</td></tr></tbody></table>
    ${rows.length ? `<h2>${from + 1}~${from + 10}계단</h2><ul class="log">${rows.join('')}</ul>
      <div class="duo"><button data-act="turn" data-v="${from - 9}"${from ? '' : ' disabled'}>앞 계단</button><button data-act="turn" data-v="${from + 11}"${tried > from + 10 ? '' : ' disabled'}>다음 계단</button></div>` : '<p>아직 도전한 계단이 없어요.</p>'}
    ${badgeList()}
    ${back}`, { turn(v) { recordPage(Number(v)); }, take(v) { stair(Number(v)); }, home: goHome });
}

/** 분야별 배지와 다음 배지까지 남은 수 */
function badgeList() {
  const { badges } = state.climb;
  return `<h2>분야별 배지</h2><ul class="badges">${CATS.map((cat) => {
    const count = badges[cat] ?? 0;
    const next = BADGES.find(([least]) => count < least);
    return `<li><b data-badge="${badgeOf(count)}">${badgeOf(count) || '·'}</b><span>${cat}</span><small>${next ? `${count} / ${next[0]}` : `${count}개`}</small></li>`;
  }).join('')}</ul><p class="sub">첫 도전에 맞힌 문제만 세요.</p>`;
}

const joined = () => loggedIn() && state.me.rank === 1;
/** @returns 내 순위와 바로 앞사람. 랭킹을 받지 못했거나 아직 순위에 없으면 null */
const mineIn = (rows) => { const i = rows.findIndex((r) => r.me); return i < 0 ? null : { mine: rows[i], ahead: rows[i - 1] }; };
const standing = (topic) => board(topic).then(mineIn, () => null);
const chase = ({ mine, ahead }, name = '전체') => (!ahead ? `${name} ${mine.place}위, 맨 앞이에요!` : `${name} ${mine.place}위 · ${ahead.score > mine.score ? `앞사람 ${ahead.name} 님과 ${(ahead.score - mine.score).toLocaleString()}점 차이` : `${ahead.name} 님과 점수가 같아요`}`);

async function ranking(topic = 0) {
  show(`<h1>랭킹</h1><p class="sub wait">순위를 불러오고 있어요.</p>${back}`, { home: goHome });
  const waiting = app.querySelector('.wait');
  if (joined()) await backUp();
  let rows;
  let masters = [];
  try { [rows, topicList, masters] = await Promise.all([board(topic), topicList ?? topics(), topic ? [] : hall().catch(() => [])]); } catch { waiting.textContent = '순위를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.'; return; }
  if (!waiting.isConnected) return;
  const s = mineIn(rows);
  const boards = [[0, '전체'], [1, '천 계단'], ...topicList.map((t) => [t.id, t.name])];
  const name = boards.find(([id]) => id === topic)[1];
  const line = (r) => `<li${r.me ? ' class="mine"' : ''}><b>${r.place}</b>${person({ c: r.look?.c === 'w' ? 'w' : 'm', o: cleanWear(r.look?.o) }, 'i')}<span>${h(r.name)}<small>${topic < 2 && titleOf(r.top) ? `${titleOf(r.top)} · ` : ''}${r.top}${topic < 2 ? '계단' : '단계'} · 한 번에 ${r.once}</small></span><strong>${r.score.toLocaleString()}</strong></li>`;
  const unscored = loggedIn() && topic < 2 ? state.climb.top - new Set(logOf(state, 1).log.filter((x) => x[3] && passedBy(x)).map((x) => x[0])).size : 0;
  const join = `<section class="paper"><h2>나도 겨루기</h2><p>참가하면 별명, 캐릭터, 오른 계단, 누적 점수, 한 번에 통과한 계단 수와 순위가 <b>이 게임을 여는 모든 사람에게</b> 보여요. MBTI와 답은 보이지 않아요. 언제든 빠질 수 있어요.</p></section>
    <button class="main" data-act="${loggedIn() ? 'join' : 'account'}">${loggedIn() ? '동의하고 참가하기' : '로그인하고 참가하기'}</button>`;
  show(`<h1>랭킹</h1>
    ${boards.length > 2 ? `<div class="tabs wrap">${boards.map(([id, label]) => `<button data-act="tab" data-v="${id}" aria-pressed="${id === topic}">${h(label)}</button>`).join('')}</div>` : ''}
    ${s ? `<p class="rival">${h(chase(s, name))}</p><div class="duo"><button data-act="climb">계단 오르기</button><button data-act="boast">순위 자랑하기</button></div>` : joined() ? `<p>${topic ? '이 분야에서 통과한 계단이 아직 없어요.' : '내 순위를 아직 올리지 못했어요. 잠시 뒤 다시 열어 주세요.'}</p>` : join}
    ${unscored > 0 ? `<p class="sub">점수가 없는 계단이 ${unscored}개 있어요. 서버가 채점한 계단만 점수가 돼요.</p><button class="text" data-act="records">내 계단 기록에서 점수 받기</button>` : ''}
    ${rows.length ? `<p class="sub">${rows[0].people.toLocaleString()}명이 겨루고 있어요</p><ol class="board">${rows.map(line).join('')}</ol>` : '<p>아직 아무도 없어요. 첫 번째 자리를 차지해 보세요.</p>'}
    ${topic ? '' : `<h2>명예의 전당</h2>${masters.length ? `<ol class="board">${masters.map((m, i) => `<li><b>${i + 1}</b>${person({ c: m.look?.c === 'w' ? 'w' : 'm', o: cleanWear(m.look?.o) }, 'i')}<span>${h(m.name)}<small>${when(m.at)} 1,000계단 정복</small></span></li>`).join('')}</ol>` : '<p>아직 1,000계단에 오른 사람이 없어요. 첫 이름을 남겨 보세요.</p>'}`}
    <p class="sub">서버가 채점한 계단의 첫 도전 점수를 더해 순위를 정해요. 같으면 한 번에 통과한 계단이 많은 사람, 도전 횟수가 적은 사람이 앞서요.</p>
    ${joined() ? '<button class="text" data-act="leave">랭킹에서 빠지기</button><br>' : ''}${back}`, {
    account,
    join() { withProfile(() => enter(1)); },
    leave() { if (confirm('랭킹에서 빠질까요? 계단 기록은 그대로 남아요.')) enter(0); },
    tab(v) { ranking(Number(v)); },
    climb() { if (topic > 1) topicPage(topic); else withLook(() => stair()); },
    records() { records(1); },
    boast() { share(`오늘 한 판 ${name} ${s.mine.place}위, ${s.mine.score.toLocaleString()}점! 나를 따라잡을 수 있어?`); },
    home: goHome,
  });
}
async function enter(rank) {
  Object.assign(state.me, { rank, at: Date.now() });
  persist();
  if (!(await backUp())) toast('저장하지 못했어요. 인터넷에 연결되면 다시 반영해요.');
  ranking();
}

/* ---------- 문제 풀이 ---------- */
function run(day, challenge) {
  const play = state.plays[day];
  if (play) {
    if (challenge) return guess(challenge);
    return play.w ? sent(day) : ownMind(day);
  }
  const draft = (state.drafts[day] ??= { a: [], t: [], hint: false, until: 0 });
  const again = () => run(day, challenge);
  if (draft.a.length < 3) quiz(day, draft, again);
  else puzzle(day, draft, again);
}

function countdown(draft, seconds, onEnd) {
  if (!draft.until) { draft.until = Date.now() + seconds * 1000; persist(); }
  const left = () => Math.max(0, Math.min(seconds, Math.ceil((draft.until - Date.now()) / 1000)));
  const tick = () => {
    const s = left();
    const el = app.querySelector('.clock');
    el.querySelector('b').textContent = s;
    el.querySelector('i').style.transform = `scaleX(${s / seconds})`;
    el.classList.toggle('low', s <= 5);
    if (!s) { clearInterval(timer); onEnd(); }
  };
  timer = setInterval(tick, 250);
  tick();
  return left;
}
const clock = '<div class="clock"><div><i></i></div><span><b></b>초</span></div>';

/** more: 설명 뒤에 붙일 HTML */
function reveal(good, headline, why, next, more = '') {
  clearInterval(timer);
  app.querySelectorAll('button').forEach((b) => { b.disabled = true; });
  const box = document.createElement('div');
  box.className = `reveal ${good ? 'good' : 'bad'}`;
  box.setAttribute('role', 'status');
  box.innerHTML = `<em aria-hidden="true">${good ? '정답' : '오답'}</em><p><b>${h(headline)}</b> ${h(why)}${more}</p><button class="main" data-act="next">다음</button>`;
  app.append(box);
  actions = { next };
  const button = box.querySelector('button');
  button.focus({ preventScroll: true });
}

function quiz(day, draft, next) {
  const i = draft.a.length;
  const item = setFor(day).quiz[i];
  const answer = (v) => {
    const s = v < 0 ? 0 : left();
    draft.a.push(v); draft.t.push(s); draft.until = 0;
    persist();
    if (v < 0) toast('시간이 다 됐어요.');
    next();
  };
  show(`<div class="play">${track(i, `질문 ${i + 1}`)}${teacher(i)}${clock}<div class="talk"><p>${item.cat ?? setFor(day).era ?? '오늘의 질문'}</p><h1>${h(item.text)}</h1></div>${optionButtons(item.options)}</div>`, { pick: (v) => answer(Number(v)) }, 'host');
  let left = () => 0;
  left = countdown(draft, QUIZ_SECONDS, () => answer(-1));
}

function puzzle(day, draft, next) {
  const item = setFor(day).puzzle;
  let word = [];
  const finish = (solved) => {
    const p = solved ? (draft.hint ? 1 : 2) : 0;
    finishPlay(state, day, { a: draft.a, t: draft.t, p, w: null, sent: null });
    persist();
    reveal(solved, solved ? `+${[0, 200, 300][p]}점` : '아쉬워요.', item.why, next);
  };
  const tiles = item.kind === 'tiles';
  show(`<div class="play">${track(3, '수수께끼')}${clock}<div class="paper"><h1>${h(item.title)}</h1><p>${h(item.text)}</p>
    <ul>${item.lines.map((l) => `<li>${h(l)}</li>`).join('')}</ul></div>
    ${tiles ? `<div class="slots" aria-live="polite">${[...item.answer].map(() => '<span></span>').join('')}</div>${optionButtons(item.tiles, 'tiles')}` : optionButtons(item.options)}
    <div class="hint">${draft.hint ? `힌트: ${h(item.hint)}` : '<button class="text" data-act="hint">힌트 보기 (100점 감소)</button>'}</div></div>`, {
    hint() { draft.hint = true; persist(); app.querySelector('.hint').textContent = `힌트: ${item.hint}`; },
    pick(v, el) {
      if (!tiles) {
        const buttons = app.querySelectorAll('.options button');
        buttons[item.answer].classList.add('right');
        if (Number(v) !== item.answer) el.classList.add('wrong');
        return finish(Number(v) === item.answer);
      }
      const n = Number(v);
      word = word.includes(n) ? word.filter((x) => x !== n) : [...word, n];
      app.querySelectorAll('.tiles button').forEach((b, k) => b.setAttribute('aria-pressed', word.includes(k)));
      app.querySelectorAll('.slots span').forEach((s, k) => { s.textContent = item.tiles[word[k]] ?? ''; });
      if (word.length < item.answer.length) return;
      if (word.map((k) => item.tiles[k]).join('') === item.answer) return finish(true);
      toast('아직 아니에요. 다시 맞춰 보세요.');
      word = [];
      app.querySelectorAll('.tiles button').forEach((b) => b.setAttribute('aria-pressed', false));
      app.querySelectorAll('.slots span').forEach((s) => { s.textContent = ''; });
    },
  }, 'archive');
  countdown(draft, PUZZLE_SECONDS, () => finish(false));
}

/* ---------- 마음 맞히기 ---------- */
function threeQuestions(day, key, lead, who, done) {
  const picked = (state.guesses[key] ??= []);
  if (picked.length >= 3) return done(picked);
  const item = setFor(day).mind[picked.length];
  show(`<div class="play">${track(4, `속마음 ${picked.length + 1}`)}<div class="who">${scene(who.o)}${person(who, 'l')}</div><div class="talk"><p>${h(lead)}</p><h1>${h(item.text)}</h1></div>${optionButtons(item.options)}</div>`, {
    pick(v) { picked.push(Number(v)); persist(); threeQuestions(day, key, lead, who, done); },
  }, 'archive');
}

function ownMind(day) {
  threeQuestions(day, `own-${day}`, '솔직하게 답하세요. 친구가 맞힙니다.', state.me, (picked) => {
    state.plays[day].w = picked;
    delete state.guesses[`own-${day}`];
    persist();
    sent(day);
  });
}

const asPlayer = (play) => { const { me } = state; return { u: me.u, n: me.n, c: me.c, o: me.o, m: me.m, k: me.karma, l: me.last, a: play.a, t: play.t, p: play.p }; };

function sent(day) {
  const play = state.plays[day];
  if (!play.sent) { play.sent = { v: 1, c: newId(), d: day, A: asPlayer(play), w: play.w }; persist(); }
  show(`<div class="paper letter"><h1>도전장</h1><p>${h(state.me.n)}의 점수</p><strong>${score(day, play)}</strong><em aria-hidden="true">봉인</em></div>
    <p>친구가 같은 문제를 풀고, 내 답과 MBTI를 맞힐 거예요. 여러 명에게 보내도 돼요.</p>
    <button class="main" data-act="share">도전장 보내기</button>
    <p class="sub">링크에는 별명, 캐릭터, MBTI, 답변, 점수가 담겨요. 링크를 가진 사람은 볼 수 있으니 아는 사람에게만 보내세요.</p>
    ${solutions(day, play)}${back}`, {
    share() { share(`${state.me.n}의 도전장! 나를 이기고 내 마음도 맞혀 봐.`, play.sent); }, home: goHome,
  }, 'gate');
}

function guess(ch) {
  const key = ch.c;
  threeQuestions(ch.d, key, `${ch.A.n}님은 뭐라고 답했을까요?`, { c: ch.A.c, o: ch.A.o }, (picked) => {
    if (!ch.A.m) return finish('');
    show(`${track(4, '마지막')}<div class="portrait">${scene(ch.A.o)}${person({ c: ch.A.c, o: ch.A.o }, 'l')}</div><h1>${h(ch.A.n)}님의 MBTI는?</h1><p class="sub">줄마다 어울리는 쪽을 고르세요. 점수에는 영향이 없어요.</p>
      <form>${axisFields()}<button class="main">결과 보기</button></form>`, {
      submit(data) { const m = readAxes(data); if (!m) return toast('네 줄을 모두 골라 주세요.'); finish(m); },
    }, 'archive');
    function finish(m) {
      const match = { ...ch, B: asPlayer(state.plays[ch.d]), g: picked, h: m, z: '', o: '' };
      delete state.guesses[key];
      recordMatch(state, match, 'B');
      persist();
      history.replaceState(null, '', `#${encode(match)}`);
      route();
    }
    return undefined;
  });
}

function invited(ch) {
  const mine = state.matches[`${ch.c}-${state.me.u}`];
  if (mine) return result(mine.match);
  if (isMe(state, ch.A.u)) {
    return show(`<div class="paper letter"><h1>도전장</h1><p>내가 보낸 점수</p><strong>${score(ch.d, ch.A)}</strong><em aria-hidden="true">봉인</em></div><p>친구가 이 링크를 열면 대결이 시작돼요.</p><button class="main" data-act="share">다시 보내기</button>${back}`, {
      share() { share(`${ch.A.n}의 도전장! 나를 이기고 내 마음도 맞혀 봐.`, ch); }, home: goHome });
  }
  const done = state.plays[ch.d];
  return show(`<div class="portrait">${scene(ch.A.o)}${person({ c: ch.A.c, o: ch.A.o }, 'l')}</div><div class="paper letter"><h1>${h(ch.A.n)}의 도전장</h1>
    <dl><div><dt>상대의 업</dt><dd>${signed(ch.A.k)}</dd></div><div><dt>지난 판결</dt><dd>${ch.A.l ? VERDICTS[ch.A.l].name : '없음'}</dd></div><div><dt>걸린 돈</dt><dd>${POT}냥</dd></div></dl><em aria-hidden="true">봉인</em></div>
    <p>이긴 사람이 엽전 100냥을 어떻게 나눌지 정해요.${done ? ' 이 문제는 이미 풀었으니 그 점수로 겨루고, 마음 맞히기만 하면 돼요.' : ''}</p>
    <button class="main" data-act="accept">도전 받기</button>${back}`, {
    accept() { withProfile(() => run(ch.d, ch)); }, home: goHome,
  }, 'gate');
}

/* ---------- 결과와 보상 ---------- */
const solutions = (day, play) => {
  const s = setFor(day);
  const right = play ? s.quiz.filter((q, i) => q.answer === play.a[i]).length : 0;
  return `${play ? `<p class="center">퀴즈 정답 ${right}개, 오답 ${s.quiz.length - right}개</p>` : ''}${lookUp(s.quiz)}`;
};

function result(incoming) {
  const mid = matchId(incoming);
  const role = roleIn(state, incoming);
  let match = incoming;
  if (role) { match = recordMatch(state, incoming, role).match; persist(); }
  const win = winnerOf(match);
  const lose = win === 'A' ? 'B' : 'A';
  const name = (who) => (who === role ? '나' : `${match[who].n}님`);
  const settled = settle(match);
  const deciding = role && role === win && !settled;
  const title = win === 'tie' ? '비겼어요' : role === win ? '이겼어요' : role ? '이번엔 졌어요' : `${h(match[win].n)}님이 이겼어요`;

  const share10 = (who, v = VERDICTS[match.z]) => (win === 'tie' ? 5 : (who === win ? v.win : v.lose) / 10);

  show(`<h1 class="center">${title}</h1>
    <div class="versus">${['A', 'B'].map((who) => `<div class="${who === win ? 'win' : ''}"><i>${scene(match[who].o, who !== win && win !== 'tie')}${person(match[who], 's', who !== win && win !== 'tie')}</i><b>${score(match.d, match[who])}</b><span>${h(name(who))}</span><small>${match[who].m || 'MBTI 비공개'}</small></div>`).join('')}</div>
    <div class="stage" aria-hidden="true">${Array.from({ length: 10 }, () => `<i>${coin}</i>`).join('')}</div>
    ${role ? '' : claim()}
    ${settled ? settledView() : deciding ? chooser() : waiting()}
    ${mindView()}
    ${solutions(match.d, match[role])}
    ${role ? `<button class="second" data-act="again">새 도전장 보내기</button>` : ''}${back}`, {
    home: goHome,
    again() { history.pushState(null, '', location.pathname + location.search); withProfile(() => run(today(), null)); },
    claim(who) {
      state.claims[mid] = who;
      if (!state.me.n) Object.assign(state.me, { n: match[who].n, c: match[who].c, m: match[who].m, karma: match[who].k, last: match[who].l });
      persist(); result(match);
    },
    sendResult() { share(win === 'tie' ? '비겼어! 결과 확인해 봐.' : `${match[win].n}님이 이겼어! 100냥을 어떻게 나눌지 정해 줘.`, match); },
    sendVerdict() { share(win === 'tie' ? '비겼어! 돈은 반씩 나눴어.' : `100냥을 이렇게 나눴어: ${VERDICTS[match.z].name}`, match); },
    submit(data) {
      const z = data.get('z');
      if (!z) return toast('판결을 골라 주세요.');
      const decided = { ...match, z, o: cleanText(data.get('o'), NOTE_MAX) };
      recordMatch(state, decided, role);
      persist();
      history.replaceState(null, '', `#${encode(decided)}`);
      result(decided);
    },
    change(el) {
      if (el.name !== 'z') return;
      const v = VERDICTS[el.value];
      deal(share10('A', v));
    },
  });
  deal(null);
  if (settled) requestAnimationFrame(() => requestAnimationFrame(() => deal(share10('A'))));

  /** 엽전 열 닢(한 닢이 10냥)을 옮긴다. null이면 가운데에 쌓여 있다. */
  function deal(a) {
    app.querySelectorAll('.stage > i').forEach((el, i) => {
      const { x, y } = spot(i, a);
      el.style.left = `${x}%`; el.style.bottom = `${y}px`;
    });
  }

  function claim() {
    return `<section class="paper"><h2>이 대결에 참가했나요?</h2><p class="sub">다른 브라우저에서 풀었다면 본인을 골라 주세요. 돈과 업은 이 브라우저에 기록돼요.</p>
      <div class="pair">${['A', 'B'].map((who) => `<button class="second" data-act="claim" data-v="${who}">${h(match[who].n)}</button>`).join('')}</div></section>`;
  }
  function waiting() {
    return `<section class="paper"><h2>${h(match[win].n)}님의 판결을 기다립니다</h2>
      ${role ? `<p>이 결과를 보내야 상대가 결정할 수 있어요. 결정한 뒤 보내 주는 링크를 열면 내 몫이 들어와요.</p><button class="main" data-act="sendResult">결과 보내기</button>` : ''}</section>`;
  }
  function chooser() {
    const foe = match[lose];
    return `<section class="paper"><h2>100냥을 판결하라</h2>
      <p class="sub">내 업 ${signed(match[win].k)} · ${h(foe.n)}님 업 ${signed(foe.k)}, 지난 판결 ${foe.l ? VERDICTS[foe.l].name : '없음'}</p>
      <form><div class="verdicts">${Object.entries(VERDICTS).map(([id, v]) => `<label class="verdict"><input type="radio" name="z" value="${id}">
        <span><b>${v.name}</b><small>${v.desc}</small><strong>나 ${withKarma(v.win, match[win].k)} : ${withKarma(v.lose, foe.k)} 상대</strong>
        <em class="${v.karma > 0 ? 'up' : v.karma < 0 ? 'down' : ''}">업 ${signed(v.karma)}</em></span></label>`).join('')}
      </div><label class="field">한마디 (선택)<input name="o" maxlength="${NOTE_MAX}" autocomplete="off" placeholder="예: 다음엔 네가 사"></label>
      <button class="main">도장 찍기</button><p class="sub center">정하면 바꿀 수 없어요</p></form></section>`;
  }
  function settledView() {
    const v = VERDICTS[match.z];
    const share = (who) => (win === 'tie' ? 50 : who === win ? v.win : v.lose);
    return `<section class="paper"><h2>${win === 'tie' ? '비겨서 반씩 나눴어요' : `${h(name(win))}의 판결`}</h2>
      ${win === 'tie' ? '' : `<em class="stamp">${v.name}</em>`}${match.o ? `<blockquote>${h(match.o)}</blockquote>` : ''}
      <div class="pair">${['A', 'B'].map((who) => `<p><span>${h(name(who))}</span><b>${settled[who].coins}냥</b>
        <small>기본 ${share(who)}냥, 업 ${signed(match[who].k)} 반영</small>${settled[who].karma ? `<small>이 판결로 업 ${signed(settled[who].karma)}</small>` : ''}</p>`).join('')}</div>
      ${role === win || (win === 'tie' && role) ? `<button class="main" data-act="sendVerdict">${win === 'tie' ? '결과' : '판결'} 보내기</button>` : ''}</section>`;
  }
  function mindView() {
    const items = setFor(match.d).mind;
    const same = countSame(match.w, match.g);
    const topic = talkTopic(match.A.m, match.B.m, match.d);
    return `<section class="paper"><h2>속마음 ${same} / 3 적중</h2>
      <ul class="minds">${items.map((x, i) => `<li><span>${h(x.text)}</span><b>${h(match.A.n)}: ${h(x.options[match.w[i]])}</b>
        <small class="${match.w[i] === match.g[i] ? 'up' : ''}">${match.w[i] === match.g[i] ? `${h(match.B.n)}님이 맞혔어요` : `${h(match.B.n)}님의 예상: ${h(x.options[match.g[i]])}`}</small></li>`).join('')}
      ${match.A.m && match.h ? `<li><span>MBTI</span><b>${h(match.A.n)}: ${match.A.m}</b><small>${h(match.B.n)}님의 예상: ${match.h}, ${countSame(match.A.m, match.h)}글자 일치</small></li>` : ''}</ul>
      ${topic ? `<div class="topic"><h3>둘이 나눌 이야기 (${topic.letters})</h3><p>${topic.text}</p></div>` : ''}</section>`;
  }
}

/* ---------- 이동 ---------- */
function route() {
  if (location.hash.length < 2) return home();
  const match = decode(location.hash.slice(1));
  if (!match) return show(`<div class="portrait">${person({}, 'l')}</div><h1>링크를 읽을 수 없어요</h1><p>링크가 중간에 잘렸을 수 있어요. 친구에게 다시 보내 달라고 해 주세요.</p>${back}`, { home: goHome });
  return match.B ? result(match) : invited(match);
}
addEventListener('hashchange', route);
addEventListener('popstate', route);
const came = await finishLogin();
route();
if (came === 'fail') toast('로그인하지 못했어요. 다시 해 주세요.');
if (loggedIn()) {
  const saved = await backUp(true);
  if (came === 'ok') toast(saved ? '로그인했어요. 이제 기록이 저장돼요.' : '로그인했지만 기록을 저장하지 못했어요. 잠시 뒤 다시 해 볼게요.');
}
