import { setFor } from './content.js';
import { VERDICTS, AXES, POT, QUIZ_SECONDS, PUZZLE_SECONDS, score, winnerOf, settle, withKarma, talkTopic, countSame, isMbti } from './rules.js';
import { encode, decode, matchId, cleanText, NAME_MAX, NOTE_MAX } from './link.js';
import { load, save, newId, finishPlay, roleIn, recordMatch } from './store.js';
import { face, scene, persimmon, magpie, letter, basket, spot } from './art.js';

const app = document.getElementById('app');
const state = load(localStorage);
let timer = 0;
let actions = {};

const h = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const today = () => { const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); };
const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
const persist = () => { if (!save(localStorage, state)) toast('이 브라우저에는 기록을 저장할 수 없어요. 창을 닫으면 사라져요.'); };

function toast(text) {
  const el = document.getElementById('toast');
  el.textContent = text;
  el.className = 'show';
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { el.className = ''; }, 3200);
}

const THEME = { home: '#4a1d8f', gold: '#ffc21f', orange: '#ff7a1f', jade: '#1fc492', pink: '#ff8fb4', night: '#4a1d8f' };
/** look: 화면의 바탕색 이름 (styles.css의 body[data-look]) */
function show(html, acts = {}, look = 'gold') {
  clearInterval(timer);
  document.body.dataset.look = look;
  document.querySelector('meta[name=theme-color]').content = THEME[look];
  actions = acts;
  app.innerHTML = html;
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
const linkOf = (match) => `${location.origin}${location.pathname}#p=${encode(match)}`;

async function share(text, match) {
  const url = linkOf(match);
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
const track = (done) => `<div class="track" role="img" aria-label="다섯 단계 중 ${done}단계 완료">${[0, 1, 2, 3, 4].map((i) => `<i class="${i < done ? 'on' : i === done ? 'now' : ''}">${persimmon}</i>`).join('')}</div>`;
const optionButtons = (options, cls = '') => `<div class="options ${cls}">${options.map((o, i) => `<button data-act="pick" data-v="${i}">${h(o)}</button>`).join('')}</div>`;

/* ---------- MBTI 선택 ---------- */
const axisFields = (value = '') => AXES.map((x, i) => `
  <fieldset class="axis"><legend class="sr">${x.a} 또는 ${x.b}</legend>
    ${[[x.a, x.aText], [x.b, x.bText]].map(([c, t]) => `<label><input type="radio" name="x${i}" value="${c}" ${value[i] === c ? 'checked' : ''}><span><b>${c}</b>${t}</span></label>`).join('')}
  </fieldset>`).join('');
const readAxes = (data) => { const m = [0, 1, 2, 3].map((i) => data.get(`x${i}`) ?? '').join(''); return isMbti(m) ? m : ''; };

function profile(next) {
  show(`<div class="portrait">${face(state.me.m)}</div><h1>나는 누구?</h1>
    <form>
      <label class="field">별명<input name="n" maxlength="${NAME_MAX}" required autocomplete="off" value="${h(state.me.n)}" placeholder="친구가 알아볼 이름"></label>
      <h2>나의 MBTI</h2>
      <p class="sub">네 줄을 고르면 내 캐릭터가 정해져요. 재미로 보는 성향이고, 점수에는 영향이 없어요.</p>
      ${axisFields(state.me.m)}
      <button class="main">저장</button>
      <button type="button" class="text" data-act="skip">MBTI는 비공개로 하기</button>
    </form>`, {
    submit(data) { finish(data, readAxes(data), true); },
    skip() { finish(new FormData(app.querySelector('form')), '', false); },
    change() { app.querySelector('.portrait').innerHTML = face(readAxes(new FormData(app.querySelector('form')))); },
  }, 'gold');
  function finish(data, m, needMbti) {
    const n = cleanText(data.get('n'), NAME_MAX);
    if (!n) return toast('별명을 적어 주세요.');
    if (needMbti && !m) return toast('네 줄을 모두 고르거나 비공개를 눌러 주세요.');
    Object.assign(state.me, { n, m });
    persist();
    next();
  }
}
const withProfile = (next) => (state.me.n ? next() : profile(next));

/* ---------- 처음 화면 ---------- */
function home() {
  const { me } = state;
  const day = today();
  const play = state.plays[day];
  const cta = !play
    ? `<button class="main" data-act="start">${state.drafts[day] ? '이어서 하기' : '오늘의 문제 풀기'}</button><p class="sub center">퀴즈 3개와 퍼즐 1개, 5분이면 끝나요</p>`
    : `<button class="main" data-act="start">친구에게 도전장 보내기</button><p class="sub center">오늘 점수 ${score(day, play)}점</p>`;
  const recent = Object.entries(state.matches).sort((x, y) => y[1].at - x[1].at).slice(0, 10);
  show(`<div class="hero">${scene(me.karma, me.gam, me.n ? me.m : null)}
      <h1>오늘<br>한 판</h1>${me.n ? `<button class="me" data-act="profile" aria-label="${h(me.n)}, 내 정보 수정">${face(me.m)}<span>${h(me.n)}</span></button>` : ''}</div>
    <dl class="stats"><div><dt>모은 감</dt><dd>${me.gam}</dd></div><div><dt>업</dt><dd>${signed(me.karma)}</dd></div><div><dt>연속</dt><dd>${me.streak}일</dd></div></dl>
    ${cta}
    <details><summary>뿌린 대로 거두는 규칙</summary>
      <p>대결마다 감 한 접(${POT}개)이 걸려요. <b>이긴 사람이 어떻게 나눌지 정해요.</b></p>
      <table><thead><tr><th>결정</th><th>승자 : 패자</th><th>승자의 업</th></tr></thead><tbody>
      ${Object.values(VERDICTS).map((v) => `<tr><td>${v.name}</td><td>${v.win} : ${v.lose}</td><td>${signed(v.karma)}</td></tr>`).join('')}</tbody></table>
      <p>업은 다음 대결부터 돌아와요. 업 1점마다 내가 받는 감이 5%씩 늘거나 줄어요. 업은 −10에서 +10까지예요.</p>
    </details>
    ${recent.length ? `<section><h2>지난 대결</h2><ul class="history">${recent.map(([mid, e]) => {
      const w = winnerOf(e.match); const foe = e.role === 'A' ? e.match.B : e.match.A;
      const status = w !== 'tie' && !e.match.z ? (w === e.role ? '나눌 차례' : '결정 기다리는 중') : `감 +${settle(e.match)[e.role].gam}`;
      return `<li><button data-act="open" data-v="${mid}">${face(foe.m)}<span>${h(foe.n)}</span><span>${w === 'tie' ? '무승부' : w === e.role ? '승' : '패'}</span><span>${status}</span></button></li>`;
    }).join('')}</ul></section>` : ''}`, {
    start() { withProfile(() => run(day, null)); },
    profile() { profile(home); },
    open(mid) { go(`#p=${encode(state.matches[mid].match)}`); },
  }, 'home');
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

function reveal(good, headline, why, next) {
  clearInterval(timer);
  app.querySelectorAll('button').forEach((b) => { b.disabled = true; });
  const box = document.createElement('div');
  box.className = `reveal ${good ? 'good' : 'bad'}`;
  box.setAttribute('role', 'status');
  box.innerHTML = `${face(state.me.m, good ? 'win' : 'lose')}<p><b>${h(headline)}</b> ${h(why)}</p><button class="main" data-act="next">다음</button>`;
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
    const good = v === item.answer;
    app.querySelectorAll('.options button').forEach((b, n) => {
      if (n === item.answer) b.classList.add('right'); else if (n === v) b.classList.add('wrong');
    });
    reveal(good, good ? `정답! +${100 + s * 2}점` : v < 0 ? '시간이 다 됐어요.' : '아쉬워요.', item.why, next);
  };
  show(`<div class="play">${track(i)}${clock}<div class="ask"><div class="bubble"><p class="step">퀴즈 ${i + 1}</p><h1>${h(item.text)}</h1></div><div class="host">${face("ENTJ")}</div></div>${optionButtons(item.options)}</div>`, { pick: (v) => answer(Number(v)) }, 'orange');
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
    reveal(solved, solved ? `풀었어요! +${[0, 200, 300][p]}점` : '아쉬워요.', item.why, next);
  };
  const tiles = item.kind === 'tiles';
  show(`<div class="play">${track(3)}${clock}<div class="ask"><div class="bubble side"><p class="step">${h(item.title)}</p><h1>${h(item.text)}</h1></div><div class="host">${face("ISTJ")}</div></div>
    <ul class="clues">${item.lines.map((l) => `<li>${h(l)}</li>`).join('')}</ul>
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
  }, 'jade');
  countdown(draft, PUZZLE_SECONDS, () => finish(false));
}

/* ---------- 마음 맞히기 ---------- */
function threeQuestions(day, key, lead, done) {
  const picked = (state.guesses[key] ??= []);
  if (picked.length >= 3) return done(picked);
  const item = setFor(day).mind[picked.length];
  show(`<div class="play">${track(4)}<p class="lead">${h(lead)}</p><div class="ask"><div class="bubble"><p class="step">마음 맞히기 ${picked.length + 1}</p><h1>${h(item.text)}</h1></div><div class="host">${face("ENFP")}</div></div>${optionButtons(item.options)}</div>`, {
    pick(v) { picked.push(Number(v)); persist(); threeQuestions(day, key, lead, done); },
  }, 'pink');
}

function ownMind(day) {
  threeQuestions(day, `own-${day}`, '솔직하게 골라 주세요. 친구가 내 답을 맞힐 거예요.', (picked) => {
    state.plays[day].w = picked;
    delete state.guesses[`own-${day}`];
    persist();
    sent(day);
  });
}

const asPlayer = (play) => { const { me } = state; return { u: me.u, n: me.n, m: me.m, k: me.karma, l: me.last, a: play.a, t: play.t, p: play.p }; };

function sent(day) {
  const play = state.plays[day];
  if (!play.sent) { play.sent = { v: 1, c: newId(), d: day, A: asPlayer(play), w: play.w }; persist(); }
  show(`<div class="post">${magpie}${letter}<b>${score(day, play)}점</b></div><h1>도전장이 준비됐어요</h1>
    <p>친구가 같은 문제를 풀고, 내 답과 MBTI를 맞힐 거예요. 여러 명에게 보내도 돼요.</p>
    <button class="main" data-act="share">도전장 보내기</button>
    <p class="sub">링크에는 별명, MBTI, 답변, 점수가 담겨요. 링크를 가진 사람은 볼 수 있으니 아는 사람에게만 보내세요.</p>
    ${solutions(day)}${back}`, {
    share() { share(`${state.me.n}의 도전장! 나를 이기고 내 마음도 맞혀 봐.`, play.sent); }, home: goHome,
  }, 'gold');
}

function guess(ch) {
  const key = ch.c;
  threeQuestions(ch.d, key, `${ch.A.n}님은 뭐라고 답했을까요?`, (picked) => {
    if (!ch.A.m) return finish('');
    show(`${track(4)}<p class="step">마지막</p><h1>${h(ch.A.n)}님의 MBTI는?</h1><p class="sub">줄마다 어울리는 쪽을 고르세요. 점수에는 영향이 없어요.</p>
      <form>${axisFields()}<button class="main">결과 보기</button></form>`, {
      submit(data) { const m = readAxes(data); if (!m) return toast('네 줄을 모두 골라 주세요.'); finish(m); },
    }, 'pink');
    function finish(m) {
      const match = { ...ch, B: asPlayer(state.plays[ch.d]), g: picked, h: m, z: '', o: '' };
      delete state.guesses[key];
      recordMatch(state, match, 'B');
      persist();
      history.replaceState(null, '', `#p=${encode(match)}`);
      route();
    }
    return undefined;
  });
}

function invited(ch) {
  const mine = state.matches[`${ch.c}-${state.me.u}`];
  if (mine) return result(mine.match);
  if (ch.A.u === state.me.u) {
    return show(`<div class="post">${magpie}${letter}<b>${score(ch.d, ch.A)}점</b></div><h1>내가 보낸 도전장이에요</h1><p>친구가 이 링크를 열면 대결이 시작돼요.</p><button class="main" data-act="share">다시 보내기</button>${back}`, {
      share() { share(`${ch.A.n}의 도전장! 나를 이기고 내 마음도 맞혀 봐.`, ch); }, home: goHome });
  }
  const done = state.plays[ch.d];
  return show(`<div class="post">${magpie}${letter}<b>도전장</b></div><h1>${h(ch.A.n)}님이<br>한 판 하자는데?</h1>
    <dl class="stats"><div><dt>상대의 업</dt><dd>${signed(ch.A.k)}</dd></div><div><dt>지난 결정</dt><dd>${ch.A.l ? VERDICTS[ch.A.l].name : '없음'}</dd></div><div><dt>걸린 감</dt><dd>${POT}</dd></div></dl>
    <p>이긴 사람이 감 한 접을 어떻게 나눌지 정해요.${done ? ' 이 문제는 이미 풀었으니 그 점수로 겨루고, 마음 맞히기만 하면 돼요.' : ''}</p>
    <button class="main" data-act="accept">도전 받기</button>${back}`, {
    accept() { withProfile(() => run(ch.d, ch)); }, home: goHome,
  }, 'gold');
}

/* ---------- 결과와 보상 ---------- */
const solutions = (day) => {
  const s = setFor(day);
  return `<details><summary>정답과 풀이</summary><ol>${s.quiz.map((x) => `<li>${h(x.text)} <b>${h(x.options[x.answer])}</b></li>`).join('')}<li>${h(s.puzzle.title)}: ${h(s.puzzle.why)}</li></ol></details>`;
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
  const mood = (who, v) => (v ? (share10(who, v) >= 5 ? 'win' : 'lose') : who === win ? 'win' : win === 'tie' ? '' : 'lose');

  show(`<h1 class="center">${title}</h1>
    <div class="versus">${['A', 'B'].map((who) => `<div class="${who === win ? 'win' : ''}"><i data-face="${who}">${face(match[who].m, mood(who, VERDICTS[match.z]))}</i><b>${score(match.d, match[who])}</b><span>${h(name(who))}</span><small>${match[who].m || 'MBTI 비공개'}</small></div>`).join('')}</div>
    <div class="stage" aria-hidden="true">${Array.from({ length: 10 }, () => `<i>${persimmon}</i>`).join('')}<div>${basket}${basket}</div></div>
    ${role ? '' : claim()}
    ${settled ? settledView() : deciding ? chooser() : waiting()}
    ${mindView()}
    ${solutions(match.d)}
    ${role ? `<button class="second" data-act="again">새 도전장 보내기</button>` : ''}${back}`, {
    home: goHome,
    again() { history.pushState(null, '', location.pathname + location.search); withProfile(() => run(today(), null)); },
    claim(who) {
      state.claims[mid] = who;
      if (!state.me.n) Object.assign(state.me, { n: match[who].n, m: match[who].m, karma: match[who].k, last: match[who].l });
      persist(); result(match);
    },
    sendResult() { share(win === 'tie' ? '비겼어! 결과 확인해 봐.' : `${match[win].n}님이 이겼어! 감을 어떻게 나눌지 정해 줘.`, match); },
    sendVerdict() { share(win === 'tie' ? '비겼어! 감은 반씩 나눴어.' : `감 한 접을 이렇게 나눴어: ${VERDICTS[match.z].name}`, match); },
    submit(data) {
      const z = data.get('z');
      if (!z) return toast('나누는 방법을 골라 주세요.');
      const decided = { ...match, z, o: cleanText(data.get('o'), NOTE_MAX) };
      recordMatch(state, decided, role);
      persist();
      history.replaceState(null, '', `#p=${encode(decided)}`);
      result(decided);
    },
    change(el) {
      if (el.name !== 'z') return;
      const v = VERDICTS[el.value];
      deal(share10('A', v));
      for (const who of ['A', 'B']) app.querySelector(`[data-face=${who}]`).innerHTML = face(match[who].m, mood(who, v));
    },
  }, win === 'tie' ? 'gold' : role === lose ? 'night' : 'orange');
  deal(null);
  if (settled) requestAnimationFrame(() => requestAnimationFrame(() => deal(share10('A'))));

  /** 감 10개를 바구니로 옮긴다. null이면 아직 가운데에 쌓여 있다. */
  function deal(a) {
    app.querySelectorAll('.stage > i').forEach((el, i) => {
      const { x, y } = a === null ? { x: spot(i, 10).x + 25, y: spot(i, 10).y - 38 } : spot(i, a);
      el.style.left = `${x}%`; el.style.bottom = `${y}px`; el.style.zIndex = a === null ? 2 : 0;
    });
  }

  function claim() {
    return `<section class="panel"><h2>이 대결에 참가했나요?</h2><p class="sub">다른 브라우저에서 풀었다면 본인을 골라 주세요. 감과 업은 이 브라우저에 기록돼요.</p>
      <div class="pair">${['A', 'B'].map((who) => `<button class="second" data-act="claim" data-v="${who}">${h(match[who].n)}</button>`).join('')}</div></section>`;
  }
  function waiting() {
    return `<section class="panel"><h2>${h(match[win].n)}님이 감 한 접을 나눌 차례예요</h2>
      ${role ? `<p>이 결과를 보내야 상대가 결정할 수 있어요. 결정한 뒤 보내 주는 링크를 열면 내 감이 들어와요.</p><button class="main" data-act="sendResult">결과 보내기</button>` : ''}</section>`;
  }
  function chooser() {
    const foe = match[lose];
    return `<section class="panel"><h2>감 한 접, 어떻게 나눌까요?</h2>
      <p class="sub">내 업 ${signed(match[win].k)} · ${h(foe.n)}님 업 ${signed(foe.k)}, 지난 결정 ${foe.l ? VERDICTS[foe.l].name : '없음'}</p>
      <form><div class="verdicts">${Object.entries(VERDICTS).map(([id, v]) => `<label class="verdict"><input type="radio" name="z" value="${id}">
        <span><b>${v.name}</b><small>${v.desc}</small><strong>나 ${withKarma(v.win, match[win].k)} : ${withKarma(v.lose, foe.k)} 상대</strong>
        <em class="${v.karma > 0 ? 'up' : v.karma < 0 ? 'down' : ''}">업 ${signed(v.karma)}</em></span></label>`).join('')}
      </div><label class="field">한마디 (선택)<input name="o" maxlength="${NOTE_MAX}" autocomplete="off" placeholder="예: 다음엔 떡볶이 내기야"></label>
      <button class="main">이렇게 나누기</button><p class="sub center">정하면 바꿀 수 없어요</p></form></section>`;
  }
  function settledView() {
    const v = VERDICTS[match.z];
    const share = (who) => (win === 'tie' ? 50 : who === win ? v.win : v.lose);
    return `<section class="panel"><h2>${win === 'tie' ? '비겨서 반씩 나눴어요' : `${h(name(win))}의 결정: ${v.name}`}</h2>
      ${match.o ? `<blockquote>${h(match.o)}</blockquote>` : ''}
      <div class="pair">${['A', 'B'].map((who) => `<p><span>${h(name(who))}</span><b>감 ${settled[who].gam}개</b>
        <small>기본 ${share(who)}개, 업 ${signed(match[who].k)} 반영</small>${settled[who].karma ? `<small>이 결정으로 업 ${signed(settled[who].karma)}</small>` : ''}</p>`).join('')}</div>
      ${role === win || (win === 'tie' && role) ? `<button class="main" data-act="sendVerdict">${win === 'tie' ? '결과' : '결정'} 보내기</button>` : ''}</section>`;
  }
  function mindView() {
    const items = setFor(match.d).mind;
    const same = countSame(match.w, match.g);
    const topic = talkTopic(match.A.m, match.B.m, match.d);
    return `<section class="panel"><h2>마음이 통한 정도 ${same} / 3</h2>
      <ul class="minds">${items.map((x, i) => `<li><span>${h(x.text)}</span><b>${h(match.A.n)}: ${h(x.options[match.w[i]])}</b>
        <small class="${match.w[i] === match.g[i] ? 'up' : ''}">${match.w[i] === match.g[i] ? `${h(match.B.n)}님이 맞혔어요` : `${h(match.B.n)}님의 예상: ${h(x.options[match.g[i]])}`}</small></li>`).join('')}
      ${match.A.m && match.h ? `<li><span>MBTI</span><b>${h(match.A.n)}: ${match.A.m}</b><small>${h(match.B.n)}님의 예상: ${match.h}, ${countSame(match.A.m, match.h)}글자 일치</small></li>` : ''}</ul>
      ${topic ? `<div class="topic"><h3>둘이 나눌 이야기 (${topic.letters})</h3><p>${topic.text}</p></div>` : ''}</section>`;
  }
}

/* ---------- 이동 ---------- */
function route() {
  if (!location.hash.startsWith('#p=')) return home();
  const match = decode(location.hash.slice(3));
  if (!match) return show(`<div class="portrait">${face('', 'lose')}</div><h1>링크를 읽을 수 없어요</h1><p>링크가 중간에 잘렸을 수 있어요. 친구에게 다시 보내 달라고 해 주세요.</p>${back}`, { home: goHome });
  return match.B ? result(match) : invited(match);
}
addEventListener('hashchange', route);
addEventListener('popstate', route);
route();
