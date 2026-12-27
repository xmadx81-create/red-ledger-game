// 도트 그림. 인물과 배경은 tools/make_pixel_art.py, 플레이어 캐릭터의 부위는 tools/make_looks.py로 만든다.
import { cleanWear, placeOf } from './wear.js';

// 부위 그림의 파일 이름. 순서는 wear.js의 번호와 같다.
const HAIR = { m: ['short', 'sangtu', 'long', 'curly'], w: ['braid', 'jjok', 'bob', 'long'] };
const BODY = { m: ['coat', 'dopo', 'gwanbok', 'armor', 'hoodie'], w: ['jeogori', 'hanbok', 'dangui', 'armor', 'hoodie'] };
const HAT = ['', 'gat', 'nambawi', 'fedora', 'tugu', 'ikseon'];
const ITEM = ['', 'glasses', 'brush', 'scroll', 'lantern', 'bow'];
const BOW = 5;
/** 머리 모양마다 [모자 x, 안경 x, 둘의 y]를 옮길 도트 수 */
const AT = {
  m: [[-1, -6, 0], [-2, -11, 1], [-1, -6, 0], [-2, 6, 0]],
  w: [[-9, -16, 1], [7, 18, 2], [-3, -13, 0], [1, 9, 2]],
};
/** 이 줄보다 위의 머리카락은 모자에 가린다. */
const HIDE = { gat: 76, nambawi: 84, fedora: 77, tugu: 82, ikseon: 81 };
// 옷은 남색으로 그려 두고, 남색 다섯 단계를 다른 색 다섯 단계로 바꾼다.
const NAVY = ['12151c', '1f2631', '33404d', '566571', '8b9693'];
const DYES = [NAVY, ['2c1a1b', '5a3029', 'b3261c', '99614a', 'd9a37c'], ['2c1a1b', '2c1a1b', '5a3029', '99614a', 'd9a37c'],
  ['1f2631', '566571', '8b9693', 'd8d0b8', 'd8d0b8'], ['08090d', '08090d', '12151c', '1f2631', '566571']];
const [W, H] = [195, 194];

/** 화면에 보여 줄 부분: [x, y, 너비, 높이]. 모자나 활이 있으면 위쪽까지 넣는다. */
const CROP = {
  l: (tall) => (tall ? [0, 0, W, H] : [0, 38, W, 156]),
  full: () => [0, 0, W, H],
  s: (tall) => [32, tall ? 4 : 34, 130, 144],
  i: (tall) => (tall ? [29, 2, 136, 136] : [50, 52, 92, 92]),
  body: () => [30, 58, 136, 136],
  wide: () => [0, 10, 184, 184],
};

const files = new Map();
const picture = (name) => {
  if (!files.has(name)) {
    const img = new Image();
    img.src = `game/img/wear/${name}.png`;
    const wait = img.decode().then(() => img);
    wait.catch(() => files.delete(name)); // 받지 못했으면 다음에 다시 받는다.
    files.set(name, wait);
  }
  return files.get(name);
};
const dyed = new Map();
async function cloth(name, color) {
  const key = `${name}-${color}`;
  if (!dyed.has(key)) {
    const img = await picture(name);
    const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
    const g = canvas.getContext('2d');
    g.drawImage(img, 0, 0);
    const image = g.getImageData(0, 0, W, H);
    const px = image.data;
    const swap = new Map(NAVY.map((from, i) => [parseInt(from, 16), parseInt(DYES[color][i], 16)]));
    for (let i = 0; i < px.length; i += 4) {
      const to = px[i + 3] && swap.get((px[i] << 16) | (px[i + 1] << 8) | px[i + 2]);
      if (to) { px[i] = to >> 16; px[i + 1] = (to >> 8) & 255; px[i + 2] = to & 255; }
    }
    g.putImageData(image, 0, 0);
    dyed.set(key, canvas);
  }
  return dyed.get(key);
}

async function draw(canvas) {
  const { c, o, size } = canvas.dataset;
  const [hair, body, color, hat, item] = o.split(',').map(Number);
  const [hatX, glassX, dy] = AT[c][hair];
  // 뒤에서 앞으로: [그림, x, y, 이 줄 아래만]
  const layers = await Promise.all([
    item === BOW && [picture('item-bow')],
    [picture(`${c}-skin-${BODY[c][body]}`)],
    [picture(`${c}-neck-${HAIR[c][hair]}`)],
    [cloth(`${c}-body-${BODY[c][body]}`, color)],
    [picture(`${c}-head-${HAIR[c][hair]}`), 0, 0, hat ? HIDE[HAT[hat]] + dy : 0],
    item === 1 && [picture('item-glasses'), glassX, dy],
    HAT[hat] === 'gat' && [picture(`${c}-string-${HAIR[c][hair]}`)],
    hat && [picture(`hat-${HAT[hat]}`), hatX, dy],
    item > 1 && item !== BOW && [picture(`item-${ITEM[item]}`)],
  ].filter(Boolean).map(async ([img, ...rest]) => [await img, ...rest]));
  if (canvas.dataset.o !== o) return; // 기다리는 사이 옷을 또 갈아입었다.
  const [x, y, w, h] = CROP[size](hat > 0 || item === BOW);
  Object.assign(canvas, { width: w, height: h }); // 크기를 정하면 지워진다.
  const g = canvas.getContext('2d');
  for (const [img, dx = 0, down = 0, from = 0] of layers) g.drawImage(img, 0, from, W, H - from, dx - x, down + from - y, W, H - from);
}
/** person()이 만든 빈 캔버스에 그림을 그린다. 화면을 바꿀 때마다 부른다. */
export const paint = (root) => root.querySelectorAll('canvas[data-o]').forEach((el) => draw(el).catch(() => {}));

/**
 * 플레이어 캐릭터(c: m 남, w 여, o: 옷차림)를 보여 준다. 캐릭터를 고르지 않은 이전 참가자는 MBTI로 정하고, 그것도 없으면 그림자다.
 * size: l 상반신, full 모자 자리까지 늘 같은 크기, s 대결 얼굴, i 아이콘, body 옷이 보이는 아이콘, wide 물건이 보이는 아이콘. dim: 어둡게
 */
export function person({ c, m, o } = {}, size, dim = false) {
  if (c) {
    const wear = cleanWear(o);
    const [, , w, h] = CROP[size](wear[3] > 0 || wear[4] === BOW);
    return `<canvas class="px ${size}${dim ? ' dim' : ''}${h === H ? ' tall' : ''}" width="${w}" height="${h}" data-c="${c}" data-o="${wear}" data-size="${size}" aria-hidden="true"></canvas>`;
  }
  const who = !m ? 'x' : m[1] === 'N' ? (m[2] === 'T' ? 'nt' : 'nf') : m[3] === 'J' ? 'sj' : 'sp';
  return `<img class="px ${size}" src="game/img/${who}-${size}${dim ? '-dim' : ''}.png" alt="">`;
}

/** 고른 배경 (o: 옷차림) */
export const scene = (o, dim = false) => `<img class="place${dim ? ' dim' : ''}" src="game/img/${placeOf(o).file}.png" alt="">`;

export const coin = `<svg viewBox="0 0 24 6" shape-rendering="crispEdges" aria-hidden="true"><path fill="#08090d" d="M0 0h24v6H0z"/><path fill="#e59a3c" d="M1 1h22v3H1z"/><path fill="#d8d0b8" d="M3 1h7v1H3z"/><path fill="#99614a" d="M1 3h22v2H1zM17 1h6v2h-6z"/><path fill="#5a3029" d="M20 3h3v2h-3z"/></svg>`;

/** 엽전 i(0~9)의 자리. a는 왼쪽 더미의 개수이고 null이면 가운데에 모두 쌓는다. */
export function spot(i, a) {
  if (a === null) return { x: 50, y: i * 10 };
  return i < a ? { x: 25, y: i * 10 } : { x: 75, y: (9 - i) * 10 };
}

/** 첫 화면의 비. 움직임을 줄이도록 설정한 기기에서는 멈춘 그림만 그린다. */
export function rain(canvas) {
  const g = canvas.getContext('2d');
  const { width: w, height: hgt } = canvas;
  const drops = Array.from({ length: 70 }, () => ({ x: Math.random() * w, y: Math.random() * hgt, v: 5 + Math.random() * 5 }));
  const draw = () => {
    g.clearRect(0, 0, w, hgt);
    for (const d of drops) {
      g.fillStyle = d.v > 8 ? '#8b9693' : '#566571';
      g.fillRect(Math.round(d.x), Math.round(d.y), 1, Math.round(d.v));
      d.y += d.v; d.x -= .6;
      if (d.y > hgt) { d.y = -10; d.x = Math.random() * (w + 20); }
    }
  };
  draw();
  return matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : setInterval(draw, 50);
}
