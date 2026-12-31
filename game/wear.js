// 캐릭터 꾸미기: 선택지, 열리는 계단, 글에서 옷과 배경을 알아듣는 규칙.
// 옷차림은 [머리, 옷, 색, 모자, 물건, 배경] 번호 여섯 개로 적는다. 0은 처음부터 있는 것이다.
// 번호는 도전장 링크와 저장된 기록에 들어가므로 순서를 바꾸지 말고 뒤에만 더한다.

/** words: 알아듣는 말. 띄어쓰기는 있어도 없어도 된다. */
export const PARTS = [
  { name: '머리', at: 0, m: [
    { name: '짧은 머리', words: ['짧은 머리', '숏컷'] },
    { name: '상투', words: ['상투', '상투 머리'] },
    { name: '긴 머리', words: ['긴 머리', '장발'] },
    { name: '곱슬머리', words: ['곱슬머리', '파마', '파마머리', '펌', '뽀글머리'] },
  ], w: [
    { name: '땋은 머리', words: ['땋은 머리', '댕기 머리', '댕기'] },
    { name: '쪽머리', words: ['쪽머리', '쪽진 머리', '쪽진', '비녀'] },
    { name: '단발', words: ['단발', '단발머리', '짧은 머리'] },
    { name: '긴 생머리', words: ['긴 생머리', '생머리', '긴 머리'] },
  ] },
  { name: '옷', at: 1, m: [
    { name: '코트', words: ['코트', '외투', '목도리'] },
    { name: '도포', words: ['도포', '한복', '두루마기'] },
    { name: '관복', words: ['관복', '단령'] },
    { name: '갑옷', words: ['갑옷', '두정갑'] },
    { name: '후드티', words: ['후드티', '후드', '요즘 옷', '현대 옷'] },
  ], w: [
    { name: '저고리와 가방', words: ['저고리와 가방', '저고리', '가방'] },
    { name: '한복', words: ['한복', '치마저고리'] },
    { name: '당의', words: ['당의', '궁중 옷', '궁중 한복'] },
    { name: '갑옷', words: ['갑옷', '두정갑'] },
    { name: '후드티', words: ['후드티', '후드', '요즘 옷', '현대 옷'] },
  ] },
  { name: '색', at: 2, all: [
    { name: '남색', words: ['남색', '군청색', '파란색', '파란', '푸른'] },
    { name: '붉은색', words: ['붉은색', '붉은', '빨간색', '빨간', '빨강', '홍색'] },
    { name: '갈색', words: ['갈색', '밤색', '고동색'] },
    { name: '흰색', words: ['흰색', '흰', '하얀색', '하얀', '백색'] },
    { name: '먹색', words: ['먹색', '검은색', '검은', '검정색', '검정', '까만색', '까만'] },
  ] },
  { name: '모자', at: 3, all: [
    { name: '없음', words: [] },
    { name: '갓', words: ['갓', '흑립'] },
    { name: '남바위', words: ['남바위', '털모자', '방한모'] },
    { name: '중절모', words: ['중절모', '페도라'] },
    { name: '투구', words: ['투구', '철모'] },
    { name: '익선관', words: ['익선관', '임금 모자'] },
  ] },
  { name: '물건', at: 4, all: [
    { name: '없음', words: [] },
    { name: '안경', words: ['안경'] },
    { name: '붓', words: ['붓'] },
    { name: '두루마리', words: ['두루마리', '문서', '편지', '상소문'] },
    { name: '등불', words: ['등불', '청사초롱', '초롱'] },
    { name: '활', words: ['활', '화살', '활과 화살'] },
  ] },
  // file: game/img 안의 그림, rain: 첫 화면에 비가 내리는 곳
  { name: '배경', at: 5, all: [
    { name: '궁궐', words: ['궁궐', '궁', '대궐'], file: 'home', rain: true },
    { name: '고인돌', words: ['고인돌'], file: 'place/dolmen' },
    { name: '첨성대', words: ['첨성대', '경주'], file: 'place/cheomseongdae' },
    { name: '벽란도', words: ['벽란도', '항구', '나루'], file: 'place/port', rain: true },
    { name: '서고', words: ['서고', '서재', '책방'], file: 'place/library' },
    { name: '거북선', words: ['거북선', '바다'], file: 'place/turtleship' },
    { name: '수원 화성', words: ['수원 화성', '화성', '성곽', '성문'], file: 'place/fortress' },
    { name: '장터', words: ['장터', '시장', '저잣거리'], file: 'place/market', rain: true },
    { name: '전차 거리', words: ['전차 거리', '전차'], file: 'place/tram', rain: true },
    { name: '백두산', words: ['백두산', '백두산 천지', '천지'], file: 'place/baekdu' },
  ] },
];
export const PLAIN = [0, 0, 0, 0, 0, 0];
const [HAIR, CLOTH, COLOR, HAT, ITEM, PLACE] = [0, 1, 2, 3, 4, 5];
/** 남녀에 따른 선택지. c가 없으면 m으로 센다. */
export const optionsOf = (part, c) => PARTS[part].all ?? PARTS[part][c || 'm'];

/** 하나씩 열리는 옷과 배경: [계단, 부위, 번호]. 처음 열 계단은 계단마다, 그 뒤는 열 계단마다 */
export const UNLOCKS = [
  [1, ITEM, 1], [2, COLOR, 1], [3, HAIR, 1], [4, HAT, 1], [5, CLOTH, 1], [6, ITEM, 2], [7, COLOR, 2], [8, HAT, 2],
  [9, HAIR, 2], [10, ITEM, 3], [20, COLOR, 3], [30, CLOTH, 2], [40, PLACE, 1], [50, ITEM, 4], [60, PLACE, 2], [70, COLOR, 4],
  [80, PLACE, 3], [90, HAT, 3], [100, PLACE, 4], [110, HAIR, 3], [120, PLACE, 5], [130, ITEM, 5], [140, PLACE, 6], [150, HAT, 4],
  [160, PLACE, 7], [170, CLOTH, 3], [180, PLACE, 8], [190, CLOTH, 4], [200, PLACE, 9], [210, HAT, 5],
];
/** 이 옷이 열리는 계단. 처음부터 있는 것은 0 */
export const stairOf = (part, i) => UNLOCKS.find(([, p, k]) => p === part && k === i)?.[0] ?? 0;
// 한 계단이 열 문제이던 때는 계단마다 하나씩 열렸다. 그때 열린 것(old개)은 그대로 둔다.
const opened = ({ top, old = 0 }) => ([s], k) => s <= top || k < old;
export const isOpen = (climb, part, i) => !stairOf(part, i) || UNLOCKS.some((x, k) => x[1] === part && x[2] === i && opened(climb)(x, k));
/** 이 계단에서 새로 열리는 옷과, 다음에 열릴 옷 */
export const openedAt = (stair, old = 0) => UNLOCKS.find(([s], k) => s === stair && k >= old);
export const nextUnlock = (climb) => UNLOCKS.find((x, k) => !opened(climb)(x, k));
export const nameOf = (part, i, c) => optionsOf(part, c)[i].name;

export const placeOf = (o) => PARTS[PLACE].all[cleanWear(o)[PLACE]];

/** 믿을 수 없는 값을 옷차림으로 바꾼다. 모르는 번호는 기본으로 둔다. */
export const cleanWear = (o) => PLAIN.map((_, part) => (Array.isArray(o) && Number.isInteger(o[part]) && optionsOf(part, 'm')[o[part]] ? o[part] : 0));

/** 받침에 맞는 조사를 붙인다. */
export const josa = (word, withEnd, without) => word + ((word.charCodeAt(word.length - 1) - 0xac00) % 28 ? withEnd : without);

// 한마디로 여러 부위를 정하는 말. 따로 적은 옷이 있으면 그것이 먼저다.
const ROLES = [
  { words: ['선비', '양반'], wear: { [CLOTH]: 1, [HAT]: 1 } },
  { words: ['장군', '장수', '무사'], wear: { [CLOTH]: 3, [HAT]: 4 } },
  { words: ['임금', '왕', '임금님'], wear: { [CLOTH]: 2, [COLOR]: 1, [HAT]: 5 } },
  { words: ['왕비', '중전', '공주'], wear: { [CLOTH]: 2, [HAIR]: 1 } },
  { words: ['탐정'], wear: { [CLOTH]: 0, [HAT]: 3 } },
  { words: ['궁수'], wear: { [ITEM]: 5 } },
];
const END = '(?:에서|앞에서|앞에|앞|위에서|위에|배경|을|를|이|가|은|는|에|에는|의|과|와|도|랑|이랑|하고|만|로|으로|처럼|같은|같이|쓴|쓰고|입은|입고|든|들고|낀|끼고|한|찬|차고|인)*';
const STOP = '(?=$|[\\s,.!?~])';
const spaced = (word) => word.replace(/ /g, '\\s*');
const NO = '(?:\\s*(?:없|벗|빼|말고|안\\s|치우|지우))';

/**
 * 적은 글에서 옷을 찾는다.
 * @returns {{ wear: Object<number, number>, unknown: string[] }} wear: 부위 → 번호, unknown: 입으려 했지만 없는 것
 */
export function readWear(text, c) {
  let rest = ` ${text.replace(/\s+/g, ' ').trim()} `;
  const wear = {};
  // 옷이 아닌 것의 색은 바꿀 수 없으므로 지운다. (검은 머리, 흰 모자)
  const colors = PARTS[COLOR].all.flatMap((x) => x.words).sort((a, b) => b.length - a.length).join('|');
  rest = rest.replace(new RegExp(`(?:${colors})(?=\\s*(?:긴 |짧은 |땋은 |곱슬|생|단발|쪽|머리|모자|갓|투구|안경|붓|중절모|남바위))`, 'g'), ' ');

  const all = PARTS.flatMap(({ at }) => optionsOf(at, c).flatMap((x, i) => x.words.map((word) => ({ word, part: at, i }))))
    .sort((a, b) => (b.part === COLOR) - (a.part === COLOR) || b.word.length - a.word.length);
  for (const { word, part, i } of all) {
    // 색 이름은 '붉은도포'처럼 붙여 적기도 한다.
    const found = rest.match(new RegExp(`[\\s,.!?~]${spaced(word)}${part === COLOR ? '' : END + STOP}(${NO})?`));
    if (!found) continue;
    rest = rest.replace(found[0], '   ');
    if (found[1]) wear[part] ??= 0;
    else wear[part] = i;
  }
  for (const [part, word] of [[HAT, '모자'], [ITEM, '물건']]) {
    const none = rest.match(new RegExp(`${word}${END}${NO}\\S*`));
    if (none) { wear[part] ??= 0; rest = rest.replace(none[0], ' '); }
  }
  if (/맨손|빈손/.test(rest)) wear[ITEM] ??= 0;
  for (const role of ROLES) {
    const found = rest.match(new RegExp(`[\\s,.!?~](?:${role.words.join('|')})${END}${STOP}`));
    if (!found) continue;
    rest = rest.replace(found[0], '   ');
    for (const [part, i] of Object.entries(role.wear)) wear[part] ??= i;
  }
  const unknown = [...rest.matchAll(/[\s,.!?~]([가-힣]{1,8}?)(?:을|를)?\s?(?:쓰고|쓴|써|입고|입은|입어|들고|든|들어|차고|찬|신고|신은|끼고|낀|두르고|두른|메고|멘)(?=$|[\s,.!?~])/g)]
    .map((m) => m[1]).filter((x) => !/(?:게|히|손에|에는|에)$/.test(x));
  return { wear, unknown };
}
