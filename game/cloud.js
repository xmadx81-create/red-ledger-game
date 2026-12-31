// SNS 로그인과 기록 저장 (Supabase). 로그인하지 않아도 게임은 이 브라우저 기록만으로 그대로 돌아간다.
import { CLOUD } from './config.js';
import { merge } from './store.js';

const LOGIN = 'oneul-hanpan-login';
const PENDING = 'oneul-hanpan-pending';
export const PROVIDERS = { kakao: '카카오', google: '구글' };
export const providers = ['url', 'key', 'operator', 'contact', 'region', 'since'].every((k) => CLOUD[k]) ? CLOUD.providers.filter((p) => PROVIDERS[p]) : [];

const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const write = (key, v) => localStorage.setItem(key, JSON.stringify(v));
export const loggedIn = () => providers.length > 0 && Boolean(read(LOGIN)?.refresh);

const base64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function call(path, { method = 'GET', body, token, headers = {} } = {}) {
  const res = await fetch(CLOUD.url + path, {
    method,
    headers: { apikey: CLOUD.key, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

const keep = (s) => write(LOGIN, { access: s.access_token, refresh: s.refresh_token, until: Date.now() + s.expires_in * 1000, user: s.user.id, version: read(LOGIN)?.version ?? 0 });

/** 로그인 화면으로 떠난다. 돌아왔을 때 보던 도전장을 다시 열도록 주소의 # 뒤를 적어 둔다. */
export async function login(provider) {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(48)));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  write(PENDING, { verifier, hash: location.hash });
  const query = new URLSearchParams({ provider, redirect_to: location.origin + location.pathname, code_challenge: base64url(digest), code_challenge_method: 's256' });
  location.assign(`${CLOUD.url}/auth/v1/authorize?${query}`);
}

/** 로그인하고 돌아온 주소를 처리한다. @returns 'ok' | 'fail' | '' (로그인과 관계없는 방문) */
export async function finishLogin() {
  const query = new URLSearchParams(location.search);
  const pending = read(PENDING);
  if (!providers.length || !pending || !(query.has('code') || query.has('error'))) return '';
  localStorage.removeItem(PENDING);
  history.replaceState(null, '', location.pathname + pending.hash);
  try {
    keep(await call('/auth/v1/token?grant_type=pkce', { method: 'POST', body: { auth_code: query.get('code'), code_verifier: pending.verifier } }));
    return 'ok';
  } catch {
    return 'fail';
  }
}

async function token() {
  const s = read(LOGIN);
  if (s.until - Date.now() > 60000) return s.access;
  try {
    keep(await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh } }));
  } catch (e) {
    // 다른 탭이 먼저 갱신했으면 그 값을 쓴다.
    const now = read(LOGIN);
    if (now?.refresh && now.refresh !== s.refresh) return now.access;
    if (e.status >= 400 && e.status < 500 && e.status !== 429) localStorage.removeItem(LOGIN);
    throw e;
  }
  return read(LOGIN).access;
}

const setVersion = (version) => write(LOGIN, { ...read(LOGIN), version });
const pull = async () => (await call('/rest/v1/records?select=data,version', { token: await token() }))[0];
const row = { Prefer: 'return=representation' };

/**
 * 이 브라우저의 기록을 올린다. 그 사이 다른 기기에서 올린 기록이 있으면 받아서 합친 뒤 다시 올린다.
 * @param adopt 합친 기록을 화면과 이 브라우저에 반영하는 함수. 지금 반영할 수 없으면 false를 돌려준다.
 */
async function upload(getState, adopt, fresh) {
  if (fresh) setVersion(0);
  const put = async (data, version) => (await call(`/rest/v1/records?user_id=eq.${read(LOGIN).user}&version=eq.${version}`, { method: 'PATCH', token: await token(), headers: row, body: { data, version: version + 1, updated_at: new Date().toISOString() } })).length > 0;
  for (let i = 0; i < 4; i++) {
    const { version } = read(LOGIN);
    if (version && await put(getState(), version)) return setVersion(version + 1);
    const remote = await pull();
    if (remote) {
      const merged = merge(remote.data, getState());
      if (adopt(merged)) setVersion(remote.version);
      // 화면에 반영하지 못했으면 서버에만 올린다. 이 기기의 version은 그대로라서 다음에 다시 합친다.
      else if (await put(merged, remote.version)) return undefined;
    } else {
      try {
        await call('/rest/v1/records', { method: 'POST', token: await token(), headers: row, body: { data: getState(), version: 1 } });
        return setVersion(1);
      } catch (e) { if (e.status !== 409) throw e; }
    }
  }
  throw new Error('busy');
}

// 저장은 한 번에 하나씩 차례로 한다.
let queue = Promise.resolve();
export function sync(getState, adopt, fresh = false) {
  const job = queue.then(() => (loggedIn() ? upload(getState, adopt, fresh) : undefined));
  queue = job.catch(() => {});
  return job;
}

/** 랭킹. topic: 0 전체, 그 밖은 분야. 로그인하지 않아도 볼 수 있고, 로그인했으면 내 줄에 me가 붙는다. */
export const board = async (topic = 0) => call('/rest/v1/rpc/leaderboard', { method: 'POST', token: loggedIn() ? await token() : undefined, body: { topic } });

// 계단 채점 (supabase/setup.sql). 점수는 서버가 매기고, 이 기기는 고른 답만 보낸다.
const rpc = async (name, body) => call(`/rest/v1/rpc/${name}`, { method: 'POST', token: await token(), body });
export const startStair = (n) => rpc('start_stair', { n });
export const submitStair = (attempt, picks) => rpc('submit_stair', { attempt, picks });
export const checkAnswer = (attempt, item, pick) => rpc('check_answer', { attempt, item, pick });
export const myAttempts = () => rpc('my_attempts', {});
/** 천 계단 말고 다른 분야와 단계 목록 [{id, name, stages: [{name, stairs: [[계단, 난이도]]}]}] */
export const topics = () => call('/rest/v1/rpc/topics', { method: 'POST', body: {} });
/** 운영자 현황판. 운영자가 아니면 서버가 null을 준다. */
export const isAdmin = async () => call('/rest/v1/rpc/is_admin', { method: 'POST', token: await token(), body: {} });
export const dashboard = async () => call('/rest/v1/rpc/dashboard', { method: 'POST', token: await token(), body: {} });
/** 문제 파일의 한 부분을 서버에 올린다. 운영자만 할 수 있다. */
export const loadQuestions = (part) => rpc('load_questions', { part });
/** 명예의 전당 [{name, look, at}]. 로그인하지 않아도 볼 수 있다. */
export const hall = () => call('/rest/v1/rpc/hall', { method: 'POST', body: {} });
export const lastStair = () => call('/rest/v1/rpc/last_stair', { method: 'POST', body: {} });

export async function logout() {
  await queue;
  try { await call('/auth/v1/logout?scope=local', { method: 'POST', token: await token() }); } catch { /* 서버에 닿지 않아도 이 기기에서는 로그아웃한다 */ }
  localStorage.removeItem(LOGIN);
}

/** 로그인 정보와 서버의 기록을 지운다. 실패하면 예외를 낸다. */
export async function deleteAccount() {
  await queue;
  await call('/rest/v1/rpc/delete_me', { method: 'POST', token: await token(), body: {} });
  localStorage.removeItem(LOGIN);
}
