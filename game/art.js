import { cleanWear } from './wear.js';
import { compose } from './avatar/compose.mjs';

async function draw(canvas) {
  const { c, o, size } = canvas.dataset;
  const wear = o.split(',').map(Number);
  const sprite = await compose(c, wear, false);
  if (canvas.dataset.o !== o) return;
  const face = wear[3] ? [88, 0, 336] : [116, 62, 280];
  const [x,y,w] = ({ i: face, body: [92,238,274], wide: [40,40,472] })[size] || [0,0,512];
  canvas.getContext('2d').drawImage(sprite,x,y,w,w,0,0,canvas.width,canvas.height);
}
/** person()이 만든 빈 캔버스에 그림을 그린다. 화면을 바꿀 때마다 부른다. */
export const paint = (root) => root.querySelectorAll('canvas[data-o]').forEach((el) => draw(el).catch(() => {}));

/**
 * 플레이어 캐릭터(c: m 남, w 여, o: 옷차림)를 보여 준다. 캐릭터를 고르지 않은 이전 참가자는 MBTI로 정하고, 그것도 없으면 그림자다.
 * size: l 전신, full 모자 자리까지 늘 같은 크기, s 대결 얼굴, i 아이콘, body 옷이 보이는 아이콘, wide 물건이 보이는 아이콘. dim: 어둡게
 */
export function person({ c, m, o } = {}, size, dim = false) {
  if (c) {
    const wear = cleanWear(o);
    const side = size === 'i' ? 160 : 512;
    return `<canvas class="px ${size}${dim ? ' dim' : ''}" width="${side}" height="${side}" data-c="${c}" data-o="${wear}" data-size="${size}" aria-hidden="true"></canvas>`;
  }
  const who = !m ? 'x' : m[1] === 'N' ? (m[2] === 'T' ? 'nt' : 'nf') : m[3] === 'J' ? 'sj' : 'sp';
  return `<img class="px ${size}" src="game/img/${who}-${size}${dim ? '-dim' : ''}.png" alt="">`;
}

/** 고른 배경 (o: 옷차림) */
export const scene = (o, dim = false) => `<img class="place${dim ? ' dim' : ''}" src="game/avatar/place-${cleanWear(o)[5]}.png" alt="">`;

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
