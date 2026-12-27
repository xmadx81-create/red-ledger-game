// 대결 정보를 주소의 # 뒤에 담는다. # 뒤 내용은 웹 서버로 전송되지 않는다.
// 암호화가 아니므로 링크를 가진 사람은 내용을 읽거나 고칠 수 있다.
import { VERDICTS, CHARACTERS, isMbti, clampKarma, QUIZ_SECONDS, winnerOf } from './rules.js';
import { cleanWear } from './wear.js';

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
    u: id(p.u), n, c: Object.hasOwn(CHARACTERS, p.c) ? p.c : '', o: cleanWear(p.o), m: isMbti(p.m) ? p.m : '', k: clampKarma(int(p.k, -99, 99)),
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

// 짧은 링크: 모든 값을 큰 수 하나에 차례로 쌓고 영문과 숫자 62자로 적는다.
// 항목의 순서나 크기를 바꾸면 이미 보낸 링크가 열리지 않는다. 바꿀 때는 FORMAT을 올린다.
// 0: 캐릭터가 없던 첫 형식 (읽기만 한다), 1: 참가자마다 캐릭터가 붙는다, 2: 옷차림이 붙는다, 3: 배경이 붙는다.
// 형식 번호는 3까지 적을 수 있다. 다음부터는 3 뒤의 한 자리(지금은 늘 0)를 1로 적어 구분한다.
const FORMAT = 3;
const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const CHECK = 3833n; // 62²보다 작은 소수. 잘리거나 바뀐 링크를 걸러 낸다.
const HANGUL = 11172;
const PLAIN = HANGUL + 95; // 한글 + 기본 영문·숫자·기호. 그 밖의 글자는 PLAIN 다음에 문자 번호를 적는다.
const TYPES = ['', ...['E', 'I'].flatMap((a) => ['S', 'N'].flatMap((b) => ['T', 'F'].flatMap((c) => ['J', 'P'].map((d) => a + b + c + d))))];
const LOOKS = ['', 'm', 'w', '-', '-', '-', '-', '-']; // 캐릭터를 늘릴 자리를 남겨 둔다.
const WEAR = [8, 16, 8, 16, 16, 32]; // 머리, 옷, 색, 모자, 물건, 배경의 번호. 늘릴 자리를 남겨 둔다.
const RULINGS = ['', 'give', 'share', 'merit', 'take'];

/** 쓰기와 읽기가 같은 순서를 쓰도록 한 곳에 적는다. io(값, 크기)는 0 이상 크기 미만의 정수 하나를 쓰거나 읽는다. */
function layout(io, m) {
  const num = (v, min, max) => io(v === undefined ? 0 : v - min, max - min + 1) + min;
  const nums = (v, size, min, max) => Array.from({ length: size }, (_, i) => num(v?.[i], min, max));
  const pick = (v, all) => all[io(Math.max(0, all.indexOf(v)), all.length)];
  const ident = (v = '') => {
    const size = num(v.length || undefined, 6, 16);
    return Array.from({ length: size }, (_, i) => io(v ? parseInt(v[i], 36) : 0, 36).toString(36)).join('');
  };
  const text = (v = '', max) => {
    const chars = [...v];
    const size = io(chars.length, max + 1);
    return Array.from({ length: size }, (_, i) => {
      const code = chars[i]?.codePointAt(0) ?? 0;
      const known = code >= 0xac00 && code < 0xac00 + HANGUL ? code - 0xac00 : code >= 32 && code < 127 ? HANGUL + code - 32 : PLAIN;
      const got = io(known, PLAIN + 1);
      return String.fromCodePoint(got < HANGUL ? 0xac00 + got : got < PLAIN ? got - HANGUL + 32 : io(code, 0x110000));
    }).join('');
  };
  const format = io(FORMAT, 4);
  if (format > FORMAT || (format === 3 && io(0, 2))) throw new Error('bad format');
  // 기본 차림이면 한 자리만 써서 링크를 짧게 둔다.
  const wear = (o) => (format > 1 && io(o?.some(Boolean) ? 1 : 0, 2) ? WEAR.map((size, i) => (i === 5 && format < 3 ? 0 : io(o?.[i] ?? 0, size))) : WEAR.map(() => 0));
  const who = (p = {}) => ({
    u: ident(p.u), n: text(p.n, NAME_MAX), c: format ? pick(p.c, LOOKS) : '', o: wear(p.o), m: pick(p.m, TYPES), k: num(p.k, -10, 10), l: pick(p.l, RULINGS),
    a: nums(p.a, 3, -1, 3), t: nums(p.t, 3, 0, 20), p: num(p.p, 0, 2),
  });
  const out = { v: 1, c: ident(m.c), d: num(m.d, 0, 100000), A: who(m.A), w: nums(m.w, 3, 0, 3) };
  if (io(m.B ? 1 : 0, 2)) {
    Object.assign(out, { B: who(m.B), g: nums(m.g, 3, 0, 3), h: pick(m.h, TYPES), z: pick(m.z, RULINGS), o: text(m.o, NOTE_MAX) });
  }
  return out;
}

export function encode(raw) {
  const steps = [];
  layout((v, size) => {
    if (!Number.isInteger(v) || v < 0 || v >= size) throw new Error('bad value');
    steps.push([v, size]);
    return v;
  }, validate(raw));
  let n = steps.reduceRight((sum, [v, size]) => sum * BigInt(size) + BigInt(v), 0n);
  n = n * CHECK + (n % CHECK);
  let text = '';
  for (; n > 0n; n /= 62n) text = DIGITS[Number(n % 62n)] + text;
  return text;
}

function unpack(text) {
  let n = 0n;
  for (const c of text) {
    const digit = DIGITS.indexOf(c);
    if (digit < 0) throw new Error('bad letter');
    n = n * 62n + BigInt(digit);
  }
  const check = n % CHECK;
  n /= CHECK;
  if (n % CHECK !== check) throw new Error('bad check');
  const out = layout((_, size) => {
    const v = Number(n % BigInt(size));
    n /= BigInt(size);
    return v;
  }, {});
  if (n !== 0n) throw new Error('left over');
  return out;
}

/** 이전 형식(#p=로 시작하는 긴 링크)도 계속 연다. */
function unpackOld(text) {
  const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
}

/** 주소의 # 뒤 내용을 읽는다. 읽을 수 없으면 null */
export function decode(hash) {
  try {
    if (hash.length > 4000) return null;
    return validate(hash.startsWith('p=') ? unpackOld(hash.slice(2)) : unpack(hash));
  } catch {
    return null;
  }
}

export const matchId = (match) => `${match.c}-${match.B.u}`;
