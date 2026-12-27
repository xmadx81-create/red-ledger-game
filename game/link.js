// 대결 정보를 주소의 # 뒤에 담는다. # 뒤 내용은 웹 서버로 전송되지 않는다.
// 암호화가 아니므로 링크를 가진 사람은 내용을 읽거나 고칠 수 있다.
import { VERDICTS, isMbti, clampKarma, QUIZ_SECONDS, winnerOf } from './rules.js';

export const NAME_MAX = 10;
export const NOTE_MAX = 40;

const int = (v, min, max) => {
  if (!Number.isInteger(v) || v < min || v > max) throw new Error('bad number');
  return v;
};
const list = (v, size, min, max) => {
  if (!Array.isArray(v) || v.length !== size) throw new Error('bad list');
  return v.map((x) => int(x, min, max));
};
const id = (v) => {
  if (typeof v !== 'string' || !/^[a-z0-9]{6,16}$/.test(v)) throw new Error('bad id');
  return v;
};
export const cleanText = (v, max) => [...String(v ?? '').replace(/\s+/g, ' ').trim()].slice(0, max).join('');

function player(p) {
  const n = cleanText(p.n, NAME_MAX);
  if (!n) throw new Error('bad name');
  return {
    u: id(p.u), n, m: isMbti(p.m) ? p.m : '', k: clampKarma(int(p.k, -99, 99)),
    l: Object.hasOwn(VERDICTS, p.l) ? p.l : '',
    a: list(p.a, 3, -1, 3), t: list(p.t, 3, 0, QUIZ_SECONDS), p: int(p.p, 0, 2),
  };
}

/** 받은 값을 믿지 않고 필요한 항목만 검사해 다시 만든다. B가 없으면 도전장, 있으면 대결 결과다. */
export function validate(raw) {
  if (raw?.v !== 1) throw new Error('bad version');
  const match = { v: 1, c: id(raw.c), d: int(raw.d, 0, 100000), A: player(raw.A), w: list(raw.w, 3, 0, 3) };
  if (raw.B) {
    match.B = player(raw.B);
    if (match.B.u === match.A.u) throw new Error('same player');
    match.g = list(raw.g, 3, 0, 3);
    match.h = isMbti(raw.h) ? raw.h : '';
    const decided = winnerOf(match) !== 'tie' && Object.hasOwn(VERDICTS, raw.z);
    match.z = decided ? raw.z : '';
    match.o = decided ? cleanText(raw.o, NOTE_MAX) : '';
  }
  return match;
}

export function encode(match) {
  const bytes = new TextEncoder().encode(JSON.stringify(match));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** 읽을 수 없는 링크면 null */
export function decode(text) {
  try {
    if (text.length > 4000) return null;
    const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
    return validate(JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))));
  } catch {
    return null;
  }
}

export const matchId = (match) => `${match.c}-${match.B.u}`;
