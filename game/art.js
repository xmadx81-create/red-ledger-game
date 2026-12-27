// 게임의 모든 그림. 민화 '까치와 호랑이'와 감나무를 바탕으로 한 SVG다.
const INK = '#24123f';
const KIND = {
  tiger: { base: '#ff9b26', dark: '#ea7411', light: '#fff1d6' },
  rabbit: { base: '#fff3f8', dark: '#efc7dc', light: '#ffffff' },
  bear: { base: '#a9643c', dark: '#87482a', light: '#f1cda4' },
  fox: { base: '#ff5a36', dark: '#d93b1f', light: '#fff1e4' },
  magpie: { base: '#33255c', dark: '#24123f', light: '#ffffff' },
};

/** MBTI 가운데 두 글자와 끝 글자로 동물을 정한다. 비공개면 까치. */
export function animal(m) {
  if (!m) return 'magpie';
  if (m[1] === 'N') return m[2] === 'T' ? 'tiger' : 'rabbit';
  return m[3] === 'J' ? 'bear' : 'fox';
}

const EARS = {
  tiger: (c) => `<circle cx="27" cy="36" r="15" fill="${c.base}"/><circle cx="93" cy="36" r="15" fill="${c.base}"/><circle cx="27" cy="36" r="8" fill="${INK}"/><circle cx="93" cy="36" r="8" fill="${INK}"/>`,
  rabbit: (c) => `<g transform="rotate(-10 42 30)"><ellipse cx="42" cy="18" rx="12" ry="33" fill="${c.base}"/><ellipse cx="42" cy="20" rx="6" ry="24" fill="#ff9dbd"/></g><g transform="rotate(14 78 30)"><ellipse cx="78" cy="18" rx="12" ry="33" fill="${c.base}"/><ellipse cx="78" cy="20" rx="6" ry="24" fill="#ff9dbd"/></g>`,
  bear: (c) => `<circle cx="26" cy="36" r="16" fill="${c.base}"/><circle cx="94" cy="36" r="16" fill="${c.base}"/><circle cx="26" cy="36" r="8" fill="${c.light}"/><circle cx="94" cy="36" r="8" fill="${c.light}"/>`,
  fox: (c) => `<path d="M14 58Q8 14 20 8Q38 14 52 36Z" fill="${c.base}"/><path d="M106 58Q112 14 100 8Q82 14 68 36Z" fill="${c.base}"/><path d="M21 42Q18 22 23 18Q32 22 40 34Z" fill="${INK}"/><path d="M99 42Q102 22 97 18Q88 22 80 34Z" fill="${INK}"/>`,
  magpie: () => `<path d="M52 26Q46 8 58 14Q60 2 68 14Q76 10 70 28Z" fill="${INK}"/>`,
};
const MARKS = {
  tiger: (c) => `<g fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"><path d="M60 29V44M46 32Q49 40 48 45M74 32Q71 40 72 45M13 62Q22 62 27 66M14 78Q22 76 27 78M107 62Q98 62 93 66M106 78Q98 76 93 78"/></g><ellipse cx="60" cy="86" rx="25" ry="17" fill="${c.light}"/>`,
  rabbit: () => '',
  bear: (c) => `<ellipse cx="60" cy="85" rx="22" ry="17" fill="${c.light}"/>`,
  fox: (c) => `<path d="M11 74Q34 66 60 82Q86 66 109 74Q102 108 60 109Q18 108 11 74Z" fill="${c.light}"/>`,
  magpie: (c) => `<path d="M16 88Q34 74 60 88Q86 74 104 88Q92 109 60 109Q28 109 16 88Z" fill="${c.light}"/>`,
};

function eyes(mood, outgoing, dark) {
  const line = dark ? '#fff' : INK;
  if (mood === 'win') return `<path d="M30 66Q38 54 46 66M74 66Q82 54 90 66" fill="none" stroke="${line}" stroke-width="6" stroke-linecap="round"/>`;
  const r = outgoing ? 11 : 9;
  const sad = mood === 'lose';
  const look = sad ? 3 : 0;
  return `${[38, 82].map((x) => `<circle cx="${x}" cy="63" r="${r + 3}" fill="#fff"/><circle cx="${x}" cy="${63 + look}" r="${r - 1}" fill="${INK}"/><circle cx="${x + 3}" cy="${59 + look}" r="3.5" fill="#fff"/>`).join('')}
    ${sad ? `<path d="M26 50L46 44M94 50L74 44" stroke="${line}" stroke-width="5" stroke-linecap="round"/><path d="M92 74Q84 86 92 88Q100 86 92 74Z" fill="#53c7f2"/>` : ''}`;
}

function mouth(kind, mood, outgoing) {
  if (kind === 'magpie') return mood === 'lose' || !outgoing
    ? '<path d="M46 74Q60 66 74 74L60 92Z" fill="#ffc21f"/><path d="M47 75Q60 80 73 75" stroke="#d98a00" stroke-width="3" fill="none"/>'
    : '<path d="M46 72Q60 64 74 72L60 82Z" fill="#ffc21f"/><path d="M50 80L70 80L60 95Z" fill="#ee9d00"/>';
  const nose = `<path d="M52 75Q60 71 68 75Q66 83 60 84Q54 83 52 75Z" fill="${INK}"/>`;
  if (mood === 'lose') return `${nose}<path d="M50 97Q60 88 70 97" fill="none" stroke="${INK}" stroke-width="4.5" stroke-linecap="round"/>`;
  if (mood === 'win' || outgoing) return `${nose}<path d="M46 87Q60 92 74 87Q72 105 60 105Q48 105 46 87Z" fill="#8d1237"/><path d="M52 98Q60 93 68 98Q65 105 60 105Q55 105 52 98Z" fill="#ff7d92"/>`;
  return `${nose}<path d="M48 89Q54 96 60 88Q66 96 72 89" fill="none" stroke="${INK}" stroke-width="4.5" stroke-linecap="round"/>`;
}

const GAT = `<ellipse cx="60" cy="31" rx="52" ry="9" fill="${INK}"/><path d="M36 30L40 0Q60 -7 80 0L84 30Q60 37 36 30Z" fill="${INK}"/><path d="M37 23Q60 30 83 23L84 30Q60 37 36 30Z" fill="#ff5a36"/>`;
const SPRIG = `<path d="M84 34Q82 16 98 10" stroke="#5b3218" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M90 20Q102 4 118 14Q108 30 90 20Z" fill="#1fae74"/><circle cx="82" cy="28" r="12" fill="#ff6a1f"/><path d="M73 21L82 25L91 21L82 16Z" fill="#0f7d50"/>`;

function headShapes(m, mood = '', plain = false) {
  const kind = animal(m);
  const c = KIND[kind];
  const outgoing = m ? m[0] === 'E' : true;
  const hat = plain || !m ? '' : (m[1] === 'N' ? m[3] === 'J' : m[2] === 'T') ? GAT : SPRIG;
  return `${EARS[kind](c)}
    <path d="M60 24C96 24 112 46 112 70C112 96 92 112 60 112C28 112 8 96 8 70C8 46 24 24 60 24Z" fill="${c.base}"/>
    <path d="M108 54C113 90 92 112 60 112C44 112 31 108 22 101C70 108 98 90 108 54Z" fill="${c.dark}" opacity=".55"/>
    ${MARKS[kind](c)}<ellipse cx="24" cy="82" rx="8" ry="5" fill="#ff7d92" opacity=".75"/><ellipse cx="96" cy="82" rx="8" ry="5" fill="#ff7d92" opacity=".75"/>
    ${eyes(mood, outgoing, kind === 'magpie' || kind === 'bear')}${mouth(kind, mood, outgoing)}${hat}`;
}

export const face = (m, mood = '') => `<svg class="face" viewBox="-4 -20 128 136" aria-hidden="true">${headShapes(m, mood)}</svg>`;

/** 앉아 있는 전신 */
function seated(m, mood) {
  const kind = m === null ? 'tiger' : animal(m);
  const c = KIND[kind];
  const long = kind === 'tiger' || kind === 'fox';
  const tail = long
    ? `<g class="tail"><path d="M100 186C150 196 158 150 138 134C126 124 134 108 148 112" fill="none" stroke="${c.base}" stroke-width="17" stroke-linecap="round"/>${kind === 'tiger' ? `<path d="M112 188C150 192 156 150 138 134C126 124 134 108 148 112" fill="none" stroke="${INK}" stroke-width="17" stroke-dasharray="6 13"/>` : `<path d="M133 122C133 112 140 110 148 112" fill="none" stroke="${c.light}" stroke-width="17" stroke-linecap="round"/>`}</g>`
    : `<circle cx="108" cy="180" r="13" fill="${c.light}"/>`;
  return `${tail}<path d="M60 92C94 92 112 140 110 176Q108 196 60 196Q12 196 10 176C8 140 26 92 60 92Z" fill="${c.base}"/>
    <path d="M94 116C108 140 112 170 109 180Q104 196 60 196Q84 186 94 116Z" fill="${c.dark}" opacity=".6"/>
    <ellipse cx="58" cy="160" rx="27" ry="34" fill="${c.light}"/>
    ${kind === 'tiger' ? `<path d="M16 146L30 150M13 162L28 163M104 146L91 150M107 162L93 163" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>` : ''}
    <ellipse cx="34" cy="192" rx="20" ry="11" fill="${c.base}"/><ellipse cx="84" cy="192" rx="20" ry="11" fill="${c.base}"/>
    <path d="M28 187V194M38 187V194M78 187V194M88 187V194" stroke="${c.dark}" stroke-width="3" stroke-linecap="round"/>
    ${m === null ? headShapes('ENTP', mood, true) : headShapes(m, mood)}`;
}

const fruit = (x, y, r = 11) => `<g transform="translate(${x} ${y}) scale(${r / 11})"><path d="M0 -10C10 -13 15 -4 13 3C11 11 5 13 0 13C-5 13 -11 11 -13 3C-15 -4 -10 -13 0 -10Z" fill="#ff6a1f"/><path d="M12 -3C13 8 6 13 0 13C-3 13 -6 12 -8 10C4 10 10 5 12 -3Z" fill="#d93f0b"/><ellipse cx="-6" cy="-3" rx="3" ry="2" fill="#ffc08c"/><path d="M-10 -9L0 -5L10 -9L3 -11L0 -15L-3 -11Z" fill="#0f7d50"/></g>`;
export const persimmon = `<svg viewBox="-16 -17 32 32" aria-hidden="true">${fruit(0, 0)}</svg>`;

export const magpie = `<svg class="bird" viewBox="0 0 150 120" aria-hidden="true">
  <path d="M96 62L146 96Q148 104 138 102L88 86Z" fill="${INK}"/><path d="M98 68L134 96" stroke="#3d7bff" stroke-width="5" stroke-linecap="round"/>
  <path d="M30 40C34 16 66 12 74 34C98 42 108 62 100 82C90 100 52 98 40 76C32 62 28 54 30 40Z" fill="${INK}"/>
  <path d="M42 62C50 56 74 66 82 88C64 96 46 88 42 62Z" fill="#fff"/><path d="M66 46C90 46 102 62 100 76C84 78 70 66 66 46Z" fill="#3d7bff"/><path d="M68 48C80 50 88 56 92 64C80 64 72 58 68 48Z" fill="#fff"/>
  <circle cx="48" cy="34" r="7" fill="#fff"/><circle cx="47" cy="34" r="4" fill="${INK}"/><path d="M32 34L8 42L33 48Z" fill="#ffc21f"/>
  <path d="M58 92V108M72 93V108M52 110H64M66 110H78" stroke="#ffc21f" stroke-width="4" stroke-linecap="round"/></svg>`;

export const letter = `<svg class="letter" viewBox="0 0 320 210" aria-hidden="true"><path d="M14 40L160 6L306 40V196Q306 204 298 204H22Q14 204 14 196Z" fill="#d93f0b"/><path d="M34 22H286V150H34Z" fill="#fff8ea"/><path d="M14 40V196Q14 204 22 204H298Q306 204 306 196V40L160 142Z" fill="#ff6a1f"/><path d="M16 200L138 118L160 134L182 118L304 200Q302 204 298 204H22Q18 204 16 200Z" fill="#ff8a3c"/><g transform="translate(160 134) scale(1.9)"><circle r="16" fill="#ffc21f"/>${fruit(0, 1, 9)}</g></svg>`;

const BRANCH_FRUIT = [[238,92],[292,70],[364,98],[334,104],[262,136],[312,146],[216,74],[352,66],[330,122],[280,108],[346,136],[232,150],[306,40],[258,52]];
const LEAF = [[250,58,20],[322,52,-30],[222,132,40],[350,88,10],[272,82,-20],[374,66,60],[300,122,30],[236,118,-40],[338,34,15],[284,30,-15],[302,58,20],[362,116,-50],[222,46,-10],[318,86,50]];

/**
 * 첫 화면 배경. 업이 높으면 달이 밝고 잎이 무성하며, 낮으면 구름이 끼고 잎이 진다.
 * 열매는 기본 4개(까치밥)에 감 50개마다 하나씩 늘어난다.
 */
export function scene(karma, gam, m) {
  const fruits = Math.min(BRANCH_FRUIT.length, 4 + Math.floor(gam / 50));
  const leaves = Math.round(((karma + 10) / 20) * LEAF.length);
  const mood = karma >= 3 ? 'win' : karma <= -3 ? 'lose' : '';
  return `<svg class="scene" viewBox="0 0 390 470" preserveAspectRatio="xMidYMax slice" role="img" aria-label="감나무 아래 앉은 동물. 업 ${karma}, 감 ${gam}개">
    <defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="${karma < 0 ? '#3a3563' : '#4a1d8f'}"/><stop offset=".55" stop-color="${karma < 0 ? '#7a4a78' : '#e23b7b'}"/><stop offset="1" stop-color="${karma < 0 ? '#c98a72' : '#ffa53a'}"/></linearGradient></defs>
    <path fill="url(#sky)" d="M0 0H390V470H0Z"/>
    <circle cx="128" cy="236" r="${karma < 0 ? 78 : 96}" fill="#ffe27a" opacity=".25"/><circle cx="128" cy="236" r="74" fill="${karma < 0 ? '#e6cfa0' : '#ffe27a'}"/>
    ${karma < 0 ? '<path d="M96 222Q106 198 134 208Q150 184 176 202Q206 192 214 214Q240 212 240 230H96Z" fill="#5c4470"/>' : ''}
    <path d="M-10 350Q30 236 72 262Q104 206 146 268Q190 236 226 292Q276 246 312 284Q350 252 400 316V400H-10Z" fill="#a32a78"/>
    <path d="M-10 372Q28 288 66 310Q110 262 156 322Q206 286 250 330Q312 296 400 356V420H-10Z" fill="#6d1f72"/>
    <path d="M44 330Q66 304 88 330M160 340Q184 314 206 340M290 340Q314 318 338 342" stroke="#a32a78" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M-10 398Q120 356 240 382Q330 398 400 376V480H-10Z" fill="#0d7a5a"/><path d="M-10 424Q150 388 400 416V480H-10Z" fill="#0a6149"/>
    <g fill="none" stroke="#3c1a35" stroke-linecap="round"><path d="M322 420C312 350 336 300 318 214C312 178 296 150 262 122" stroke-width="26"/><path d="M322 262C346 214 350 172 344 116M316 214C286 190 236 190 196 152M284 142C270 112 276 84 296 54M262 122C240 108 222 106 206 112M344 150C330 120 324 90 330 60" stroke-width="10"/><path d="M288 420Q312 412 322 384Q334 412 362 420" fill="#3c1a35" stroke-width="8"/></g>
    <g class="leaves">${LEAF.slice(0, leaves).map(([x, y, r], i) => `<path transform="translate(${x} ${y}) rotate(${r})" d="M-20 0Q0 -20 20 0Q0 20 -20 0Z" fill="${i % 3 ? '#1fae74' : '#ffc21f'}"/>`).join('')}
    ${BRANCH_FRUIT.slice(0, fruits).map(([x, y]) => fruit(x, y, 15)).join('')}</g>
    <svg x="172" y="97" width="74" height="60" viewBox="0 0 150 120" class="perch">${magpie.replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg>
    <ellipse cx="112" cy="440" rx="92" ry="12" fill="#07432f"/><g transform="translate(42 226) scale(1.12)">${seated(m, mood)}</g>
    ${fruit(232, 428, 14)}${fruit(256, 434, 11)}
  </svg>`;
}

/** 감 10개가 두 바구니에 나뉜 모습. a는 왼쪽 바구니의 개수. 자리만 바꾸면 감이 굴러간다. */
export function spot(i, a) {
  const left = i < a;
  const n = left ? i : 9 - i;
  const row = n < 4 ? 0 : n < 7 ? 1 : n < 9 ? 2 : 3;
  const col = n - [0, 4, 7, 9][row];
  return { x: (left ? 25 : 75) + (col - (3 - row) / 2) * 8.4, y: 42 + row * 21 };
}
export const basket = `<svg class="basket" viewBox="0 0 160 62" aria-hidden="true"><path d="M8 8H152L134 54Q132 60 124 60H36Q28 60 26 54Z" fill="#c67a2b"/><path d="M152 8L134 54Q132 60 124 60H70Q118 52 130 8Z" fill="#a05a18"/><path d="M20 24H141M25 40H136M46 10L54 58M80 10V58M114 10L106 58" stroke="#f0ac57" stroke-width="4"/><rect y="2" width="160" height="13" rx="6.5" fill="#f0ac57"/></svg>`;
