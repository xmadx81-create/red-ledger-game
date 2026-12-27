"""꾸미기 부위(머리, 옷, 쓰는 것, 지니는 것)를 오려 같은 자리에 맞추고 도트 그림으로 바꾼다.

사용: pip install pillow numpy scipy opencv-python-headless
  python tools/make_looks.py            게임에 넣을 부위 그림을 game/img/wear 에 저장한다
  python tools/make_looks.py 결과폴더   조합을 눈으로 확인할 표를 저장한다
마지막에 나오는 자리 값은 game/art.js 의 AT 에 적는다.
머리 모양 그림은 얼굴·머리·목을 통째로 쓰고, 옷은 깃이 목 앞을 덮게 겹친다. 얼굴을 옮겨 붙이거나 턱선에서 자르지 않는다.
겹치는 순서: 활 > 옷 그림의 목(skin) > 머리 그림의 목(neck) > 옷(body) > 얼굴과 머리카락(head) > 안경, 모자, 물건
parts/masks 는 사람 영역 표시(0 배경, 40 머리카락, 80 몸 피부, 120 얼굴, 160 옷, 200 장신구)이다.
"""
import sys
from pathlib import Path
import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from make_pixel_art import pixelate, RGB

ROOT = Path(__file__).resolve().parent.parent
PARTS = ROOT / 'assets/generated/parts'
BASE = ROOT / 'assets/generated/characters'
PAD = 200  # 모자가 들어갈 위쪽 자리
W, H = 1024, 820 + PAD
YY, XX = np.mgrid[:H, :W]
C = 1024 / 396  # 남바위 안쪽 선은 396칸 눈금으로 적었다.
NECK, CHIN, FACE = 512, 532, 300  # 목 가운데 x, 턱 y, 이마에서 턱까지의 길이


def cut(path, inside=False):
    """흰 배경을 지운다. inside면 안경알처럼 둘러싸인 흰 곳도 지운다."""
    im = Image.open(path).convert('RGB')
    a = np.asarray(im).astype(int)
    light = (a.min(2) > 218) & (a.max(2) - a.min(2) < 14)
    label, count = nd.label(light)
    edge = set(label[0]) | set(label[:, 0]) | set(label[:, -1])
    edge.discard(0)
    if inside:
        size = nd.sum(light, label, range(count + 1))
        edge |= {i for i in range(1, count + 1) if size[i] > 1500}
    gone = nd.binary_dilation(np.isin(label, list(edge)), iterations=2 if inside else 5)
    return np.dstack([a, np.where(gone, 0, 255)]).astype('uint8')


def place(a, src, dst, sx, sy=None, turn=0):
    """a의 점 src가 dst에 오도록 크기를 바꿔 옮긴다."""
    sy = sy or sx
    r = np.deg2rad(turn)
    m = np.array([[np.cos(r), -np.sin(r)], [np.sin(r), np.cos(r)]]) @ np.diag([sx, sy])
    t = np.array([dst[0], dst[1] + PAD]) - m @ np.array(src, float)
    p = a.astype(np.float32)
    p[..., :3] *= p[..., 3:] / 255
    out = cv2.warpAffine(p, np.float32(np.column_stack([m, t])), (W, H), flags=cv2.INTER_AREA)
    alpha = out[..., 3:]
    out[..., :3] = np.where(alpha > 0, out[..., :3] * 255 / np.maximum(alpha, 1), 0)
    return out.clip(0, 255).astype('uint8')


def keep(a, mask):
    a = a.copy()
    a[..., 3] = np.where(mask, a[..., 3], 0)
    return a


def over(*layers):
    out = Image.new('RGBA', (layers[0].shape[1], layers[0].shape[0]))
    for x in layers:
        out.alpha_composite(Image.fromarray(x))
    return np.asarray(out).copy()


# 그림마다 잰 값: 왼눈, 오른눈, 턱 y, 이마 y
HAIR = {
    'm': {'short': ('m_short', (416, 357), (549, 355), 594, 246), 'sangtu': ('m_sangtu', (385, 426), (513, 422), 661, 307),
          'long': ('m_long', (412, 352), (535, 347), 571, 246), 'curly': ('m_curly', (494, 394), (632, 394), 640, 281)},
    'w': {'braid': ('w_braid', (401, 358), (535, 354), 584, 241), 'jjok': ('w_jjok', (524, 375), (667, 379), 626, 242),
          'bob': ('w_bob', (369, 384), (513, 378), 631, 261), 'long': ('w_long', (494, 378), (627, 381), 606, 259)},
}
BODY = {
    'm': {'coat': ('player_man', 526, 225), 'dopo': ('dopo', 475, 224), 'gwanbok': ('m_gwanbok', 460, 203), 'armor': ('m_armor', 550, 239), 'hoodie': ('m_hoodie', 547, 227)},
    'w': {'jeogori': ('w_jeogori', 527, 252), 'hanbok': ('w_hanbok', 434, 179), 'dangui': ('w_dangui', 549, 220), 'armor': ('w_armor', 503, 216), 'hoodie': ('w_hoodie', 555, 227)},
}
# 쓰는 것: 그림의 기준점, 가로·세로 크기, 눈에서 잰 높이, 이 높이 위의 머리카락은 가린다.
HAT = {'gat': dict(src=(528, 703), s=.86, y=-70, hide=-128), 'tugu': dict(src=(515, 565), s=.83, y=-78, hide=-95), 'nambawi': dict(src=(520, 432), s=.86, y=-80, hide=-85),
       'fedora': dict(src=(512, 797), s=.74, y=-62, hide=-125), 'ikseon': dict(src=(512, 838), s=.74, sy=.52, y=-78, hide=-100)}
EYE = (512, 327)  # 모자와 안경을 그려 두는 자리. 머리 모양마다 anchor 만큼 옮긴다.


def load(name):
    """그림과, 어느 점이 머리카락·목·얼굴·옷인지 돌려준다."""
    folder = BASE if name.startswith('player') else PARTS
    a = cut(folder / f'{name}.jpg')
    kind = np.asarray(Image.open(PARTS / 'masks' / f'{name}.png')) // 40
    near = nd.distance_transform_edt(kind == 0, return_distances=False, return_indices=True)
    return a, kind[tuple(near)]


def neck_x(kind, chin):
    xs = np.flatnonzero((kind[chin + 6:chin + 26] == 2).any(0))
    return (xs[0] + xs[-1]) / 2


def head(name, left, right, chin, brow):
    a, kind = load(name)
    s = FACE / (chin - brow)
    x = neck_x(kind, chin)
    r, g, b = (a[..., i].astype(int) for i in range(3))
    shirt = nd.binary_dilation((kind == 4) | ((b > r + 40) & (g > r + 25) & (np.arange(1024)[:, None] > chin - 40)), iterations=3)
    # 머리카락 사이로 비친 흰 배경을 지운다. 비녀는 둔다.
    pale = (np.minimum(np.minimum(r, g), b) > 165) & (kind == 1)
    if name != 'w_jjok':
        shirt |= nd.binary_dilation(pale, iterations=3) & (kind == 1)
    put = lambda mask: place(keep(a, mask & ~shirt), (x, chin), (NECK, CHIN), s)
    # 모자와 안경이 따라갈 자리: 두 눈의 가운데와 머리의 가운데
    row = np.flatnonzero(((kind == 1) | (kind == 3))[int(left[1]) - 40] & (a[int(left[1]) - 40, :, 3] > 0))
    spot = lambda px, py: (NECK + (px - x) * s, CHIN + (py - chin) * s)
    eye = spot((left[0] + right[0]) / 2, (left[1] + right[1]) / 2)
    crown = spot((row[0] + row[-1]) / 2, 0)[0]
    # 갓끈: 눈 바깥쪽에서 턱선을 따라 내려와 턱 밑에서 묶인다.
    string = np.zeros((H, W, 4), 'uint8')
    gap, mouth = right[0] - left[0], int(chin - (chin - brow) * .26)
    edge = np.flatnonzero((kind[mouth] == 3) & (a[mouth, :, 3] > 0))
    tie = chin + 14
    mid = (edge[0] + edge[-1]) / 2
    for side, ex in ((edge[0] + 3, left[0] - gap * .5), (edge[-1] - 3, right[0] + gap * .5)):
        ex = min(ex, side) if side < mid else max(ex, side)
        pts = [(ex, brow - 10), (ex, left[1] + 20), (side, mouth), (side * .55 + mid * .45, chin - 14), (mid, tie)]
        cv2.polylines(string, [np.int32([np.add(spot(*q), (0, PAD)) for q in pts])], False, (10, 10, 14, 255), 6)
    for dx in (-8, 12):
        cv2.polylines(string, [np.int32([np.add(spot(*q), (0, PAD)) for q in ((mid, tie), (mid + dx, tie + 90))])], False, (10, 10, 14, 255), 6)
    return put(kind == 2), put(np.isin(kind, (1, 3, 5))), string, eye, crown


def body(name, chin, brow):
    a, kind = load(name)
    if name == 'player_man':  # 목도리 위의 목은 쓰지 않는다.
        kind = np.where((kind == 5) & (np.arange(1024)[:, None] < chin), 1, kind)
    x = neck_x(kind, chin)
    cloth = (kind == 4) | ((kind == 5) & (np.arange(1024)[:, None] > chin))
    put = lambda mask: place(keep(a, mask), (x, chin), (NECK, CHIN), FACE / (chin - brow))
    return put(kind == 2), put(cloth)


def hats():
    out = {}
    ex, ey = EYE
    for name, p in HAT.items():
        a = cut(PARTS / f'{name}.jpg')
        if name == 'nambawi':  # 얼굴이 보일 안쪽을 비운다.
            hole = np.zeros((1024, 1024), 'uint8')
            cv2.fillPoly(hole, [np.int32(np.array([(150, 340), (143, 250), (148, 195), (165, 175), (200, 167), (237, 175), (255, 195), (258, 250), (249, 340)]) * C)], 1)
            a = keep(a, hole == 0)
        a = place(a, p['src'], (ex, ey + p['y']), p['s'], p.get('sy'))
        out[name] = a
    return out


def items():
    get = lambda n, *a, inside=False, **k: place(cut(PARTS / f'{n}.jpg', inside), *a, **k)
    bow = cut(PARTS / 'bow.jpg', True)
    cv2.line(bow, (551, 64), (551, 958), (170, 166, 150, 255), 6)  # 시위는 가늘어 지워지므로 다시 긋는다.
    return {'glasses': get('glasses', (514, 517), (EYE[0], EYE[1] + 4), .28, inside=True),
            'brush': get('brush', (480, 500), (175, 660), .62), 'scroll': get('scroll', (510, 510), (170, 690), .6),
            'lantern': get('lantern', (512, 610), (150, 610), .56), 'bow': place(bow, (490, 512), (820, 430), .95, turn=14)}


def dots(a):
    return np.asarray(pixelate(Image.fromarray(a), 195, gamma=.85, saturation=1.25)).copy()


NAVY = ['12151c', '1f2631', '33404d', '566571', '8b9693']
DYE = {'navy': NAVY, 'red': ['2c1a1b', '5a3029', 'b3261c', '99614a', 'd9a37c'], 'brown': ['2c1a1b', '2c1a1b', '5a3029', '99614a', 'd9a37c'],
       'black': ['08090d', '08090d', '12151c', '1f2631', '566571'], 'white': ['1f2631', '566571', '8b9693', 'd8d0b8', 'd8d0b8']}
hexa = lambda v: [int(v[i:i + 2], 16) for i in (0, 2, 4)]


def dye(a, color):
    out = a.copy()
    for x, y in zip(NAVY, DYE[color]):
        out[(a[..., :3] == hexa(x)).all(-1), :3] = hexa(y)
    return out


def move(a, dx, dy=0):
    out = np.zeros_like(a)
    h, w = a.shape[:2]
    out[max(dy, 0):h + min(dy, 0), max(dx, 0):w + min(dx, 0)] = a[max(-dy, 0):h - max(dy, 0), max(-dx, 0):w - max(dx, 0)]
    return out


def dress(p, at, who, hair, body, color='navy', hat=None, item=None):
    """at[who-hair]: 이 머리에서 (모자 x, 안경 x, 눈 y)를 옮길 도트 수"""
    hx, gx, dy = at[f'{who}-{hair}']
    top = p[f'{who}-head-{hair}'].copy()
    if hat:
        line = (EYE[1] + HAT[hat]['hide'] + PAD) * 195 / W + dy
        top[..., 3] = np.where(np.arange(top.shape[0])[:, None] > line, top[..., 3], 0)
    layers = [p[f'{who}-skin-{body}'], p[f'{who}-neck-{hair}'], dye(p[f'{who}-body-{body}'], color), top]
    if item == 'glasses':
        layers.append(move(p['item-glasses'], gx, dy))
    if hat == 'gat':
        layers.append(p[f'{who}-string-{hair}'])
    if hat:
        layers.append(move(p[f'hat-{hat}'], hx, dy))
    if item == 'bow':
        layers.insert(0, p['item-bow'])
    elif item and item != 'glasses':
        layers.append(p[f'item-{item}'])
    return over(*layers)


def save(a, path):
    """색을 바꾸지 않고 색 번호로 저장한다. 0번은 투명."""
    index = np.zeros(a.shape[:2], 'uint8')
    for i, c in enumerate(RGB):
        index[(a[..., :3] == c).all(-1) & (a[..., 3] > 0)] = i + 1
    im = Image.fromarray(index, 'P')
    im.putpalette([0, 0, 0] + RGB.astype(int).ravel().tolist())
    im.save(path, optimize=True, transparency=0)


def sheet(looks, path, cols=6):
    h, w = looks[0].shape[:2]
    out = Image.new('RGB', (cols * (w + 5), -(-len(looks) // cols) * (h + 5)), '#1f2631')
    for i, x in enumerate(looks):
        im = Image.fromarray(x)
        out.paste(im, (i % cols * (w + 5), i // cols * (h + 5)), im)
    out.resize((out.width * 2, out.height * 2), 0).save(path)


if __name__ == '__main__':
    game = len(sys.argv) < 2
    to = ROOT / 'game/img/wear' if game else Path(sys.argv[1])
    to.mkdir(parents=True, exist_ok=True)
    parts, at = {}, {}
    for who in HAIR:
        for name, p in HAIR[who].items():
            neck, top, string, eye, crown = head(*p)
            parts[f'{who}-string-{name}'] = dots(string)
            parts[f'{who}-neck-{name}'], parts[f'{who}-head-{name}'] = dots(neck), dots(top)
            at[f'{who}-{name}'] = [round(v * 195 / W) for v in (crown - EYE[0], eye[0] - EYE[0], eye[1] - EYE[1])]
        for name, p in BODY[who].items():
            parts[f'{who}-skin-{name}'], parts[f'{who}-body-{name}'] = map(dots, body(*p))
    parts |= {f'hat-{n}': dots(a) for n, a in hats().items()} | {f'item-{n}': dots(a) for n, a in items().items()}
    print(at)
    if game:
        for name, a in parts.items():
            save(a, to / f'{name}.png')
    for who in [] if game else HAIR:
        d = lambda *a, **k: dress(parts, at, who, *a, **k)
        hair, wear = list(HAIR[who]), list(BODY[who])
        sheet([d(h, b) for h in hair for b in wear], to / f'sheet-{who}.png', 5)  # 머리 x 옷 전부
        sheet([d(h, wear[(i + k) % 5], hat=t) for i, h in enumerate(hair) for k, t in enumerate(HAT)], to / f'hats-{who}.png', 5)  # 머리 x 모자 전부
        sheet([d(h, wear[(i + 1) % 5], c, item=t) for i, (h, c, t) in enumerate(zip(hair + hair[:1], ('navy', 'red', 'brown', 'black', 'white'), ('glasses', 'brush', 'scroll', 'lantern', 'bow')))]
              + [d(h, wear[(i + 2) % 5], c, t, x) for i, (h, c, t, x) in enumerate(zip(hair + hair[:1], ('white', 'red', 'black', 'brown', 'navy'), ('gat', 'ikseon', 'tugu', 'fedora', 'nambawi'), ('scroll', None, 'bow', 'glasses', 'lantern')))], to / f'mix-{who}.png', 5)
