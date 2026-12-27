"""배경 원본에서 고증에 맞지 않는 부분만 고친다. make_places.py가 부른다. (좌표는 1024 x 1024 원본 기준)

근거는 docs/캐릭터_꾸미기_준비안.md 13, 14절.
"""
import cv2
import numpy as np


def region(shape, *polys):
    m = np.zeros(shape[:2], np.uint8)
    for p in polys:
        cv2.fillPoly(m, [np.array(p, np.int32)], 255)
    return m


def heal(im, mask, r=4):
    return cv2.inpaint(im, mask, r, cv2.INPAINT_TELEA)


def lum(im):
    return (im @ np.array([.3, .59, .11]))[..., None]


def cheomseongdae(im):
    """현대식 조명등과 울타리를 지우고 달빛만 남긴다."""
    for (x0, y0, x1, y1), dx, dy in (((212, 752, 262, 796), -64, 2), ((792, 750, 842, 794), 60, 2), ((698, 718, 738, 754), 0, 38)):
        src = im[y0 + dy:y1 + dy, x0 + dx:x1 + dx].copy().astype(float)
        a = np.zeros((y1 - y0, x1 - x0), np.float32)
        a[5:-5, 5:-5] = 1
        a = cv2.GaussianBlur(a, (0, 0), 2.5)[..., None]
        im[y0:y1, x0:x1] = im[y0:y1, x0:x1] * (1 - a) + src * a
    fence = region(im.shape, [(0, 694), (359, 694), (359, 727), (0, 727)], [(662, 694), (1023, 694), (1023, 727), (662, 727)])
    im = heal(im, fence, 6)
    warm = im.astype(float)
    stone = region(im.shape, [(400, 279), (464, 232), (478, 227), (620, 252), (622, 300), (604, 330), (618, 480), (664, 738), (702, 742), (702, 778), (420, 786), (322, 754), (322, 738), (358, 738), (380, 560), (414, 420), (420, 310), (398, 305)])
    stone = cv2.GaussianBlur(stone, (0, 0), 1.5)[..., None] / 255
    moon = lum(warm) * np.array([.80, .95, 1.10]) * .80
    # 풀밭에 남은 불빛: 둘레 풀밭보다 밝은 만큼 어둡게 하고 노란 기운을 뺀다.
    glow = cv2.GaussianBlur(lum(warm)[..., 0].astype(np.float32), (0, 0), 14)[..., None]
    ground = np.clip((np.arange(im.shape[0]) - 735) / 12, 0, 1)[:, None, None]
    grass = warm * np.minimum(1, 58 / np.maximum(glow, 1)) * np.array([.74, .92, 1.15])
    out = warm * (1 - ground) + grass * ground
    out = out * (1 - stone) + moon * stone
    return out.clip(0, 255).astype(np.uint8)


def fortress(im):
    """옹성의 트인 곳을 성벽으로 잇고 가운데에 무지개문을 낸다."""
    gate = im[601:732, 446:580].copy()
    m = np.zeros(gate.shape[:2], np.uint8)
    cv2.ellipse(m, (67, 66), (65, 65), 0, 0, 360, 255, -1)
    m[66:, 2:132] = 255
    block = im[660:811, 305:378].copy()
    for i, x in enumerate((378, 451, 524)):
        part = block.copy()
        keep = np.ones(part.shape[:2], bool)
        keep[:39, 63:] = False  # 성가퀴 사이로 뒤쪽 성문이 보이게 둔다
        keep[:4] = False
        dst = im[662:813, x:x + 73]
        dst[keep] = part[keep]
    size = (104, 108)
    gate = cv2.resize(gate, size, interpolation=cv2.INTER_AREA)
    m = cv2.resize(m, size) > 127
    im[705:813, 460:564][m] = gate[m]
    return im


def turtleship(im):
    """서양 배의 돛, 줄, 줄사다리를 지우고 쇠판 등을 나무 판자와 송곳으로 바꾼다. 노는 포 구멍 아래에서 나오게 한다."""
    f = im.astype(int)
    sky = region(im.shape, [(188, 625), (290, 296), (395, 262), (412, 262), (505, 288), (604, 252), (618, 252), (716, 340), (716, 440), (790, 600), (790, 606)])
    rope = ((f[..., 0] > f[..., 2] * .78) & (sky > 0)).astype(np.uint8) * 255
    rope = cv2.dilate(rope, np.ones((7, 7), np.uint8))
    masts = region(im.shape, [(396, 232), (411, 232), (411, 540), (432, 577), (377, 577), (396, 540)], [(603, 216), (619, 216), (619, 550), (638, 587), (580, 587), (603, 550)])
    yards = region(im.shape, [(290, 302), (502, 348), (494, 380), (300, 355)], [(505, 292), (713, 343), (700, 375), (515, 345)])
    keep = im.copy()
    im = heal(im, cv2.bitwise_or(rope, yards), 5)
    # 돛대는 남긴다. 돛이 걸려 있던 자리는 돛대의 다른 부분으로 잇는다.
    im[masts > 0] = keep[masts > 0]
    im[316:366, 394:413] = im[380:430, 394:413]
    im[312:366, 601:621] = im[380:434, 601:621]
    im[262:282, 394:413] = im[236:256, 394:413]
    im[250:270, 601:621] = im[225:245, 601:621]

    xs = np.arange(196, 776)
    top = np.interp(xs, [196, 225, 300, 375, 450, 520, 600, 700, 775], [627, 592, 571, 562, 560, 561, 565, 583, 606])
    low = np.interp(xs, [196, 300, 400, 500, 600, 690, 715, 750, 775], [630, 643, 655, 664, 667, 661, 647, 625, 608])
    rng = np.random.default_rng(7)
    rows = 8
    joints = [sorted(rng.integers(196, 776, 7)) for _ in range(rows)]
    for x, a, b in zip(xs, top, low):
        for y in range(int(a), int(b) + 1):
            if masts[y, x]:
                continue
            t = (y - a) / max(b - a, 1)
            k = min(int(t * rows), rows - 1)
            shade = 1.12 - .5 * t + ((k * 37) % 5 - 2) * .035 + .05 * np.sin(x / 9 + k * 2)
            if (t * rows) % 1 < .16 * 110 / max(b - a, 25) or min(abs(x - j) for j in joints[k]) < 1:
                shade *= .5
            im[y, x] = np.clip(np.array([112, 82, 58]) * shade, 0, 255)
    for x, y in [(230, 612), (262, 596), (300, 588), (340, 580), (455, 580), (505, 578), (555, 582), (665, 594), (715, 602), (246, 628),
                 (298, 622), (350, 616), (402, 612), (455, 612), (508, 612), (560, 614), (612, 616), (664, 620), (712, 624), (330, 642), (385, 646), (440, 650), (495, 654), (550, 656), (605, 656), (655, 652)]:
        cv2.fillPoly(im, [np.array([(x - 6, y), (x + 6, y), (x + 1, y - 21)])], (30, 34, 42))
        cv2.fillPoly(im, [np.array([(x - 3, y - 1), (x + 1, y - 1), (x + 1, y - 17)])], (170, 186, 198))
    ports = [(241, 696), (283, 706), (328, 714), (375, 721), (428, 727), (482, 731), (538, 733), (597, 733)]
    oar = np.zeros(im.shape[:2], np.uint8)
    for x, y in ports:
        cv2.line(oar, (x, y + 2), (x - 31, y + 27), 255, 11)
    return heal(im, oar, 4)


def market(im):
    """청사초롱을 물들이지 않은 종이 등으로 바꾸고 술을 뗀다."""
    tassels = [(360, 537, 380, 570), (457, 520, 470, 538), (583, 535, 596, 554), (724, 561, 744, 594)]
    m = np.zeros(im.shape[:2], np.uint8)
    for x0, y0, x1, y1 in tassels:
        m[y0:y1, x0:x1] = 255
    im = heal(im, m, 5)
    for x0, y0, x1, y1 in [(352, 480, 386, 538), (453, 486, 473, 521), (579, 500, 601, 536), (718, 500, 752, 562), (524, 554, 542, 576),
                           (330, 840, 392, 900), (440, 733, 482, 766), (572, 735, 604, 772), (712, 836, 758, 890)]:
        p = im[y0:y1, x0:x1].astype(float)
        r, g, b = p[..., 0], p[..., 1], p[..., 2]
        dyed = (r > g * 1.35) & (r > 105) | (b > r * 1.12) & (b > 95) & (y0 < 600)
        v = p.max(-1, keepdims=True)
        im[y0:y1, x0:x1] = np.where(dyed[..., None], v * np.array([1, .84, .58]) * .94, p).clip(0, 255)
    return im


def library(im):
    """세워 꽂은 책을 눕혀 쌓은 책으로 바꾼다."""
    left, right = im[438:477, 214:279].copy(), im[512:551, 747:812].copy()
    m = region(im.shape, [(200, 499), (258, 499), (284, 551), (200, 551)], [(733, 476), (752, 425), (823, 425), (823, 476)], [(664, 626), (664, 566), (722, 566), (734, 626)])
    im = heal(im, m, 3)
    for part, x, y in ((left, 208, 551), (right, 748, 476), (right[:, ::-1], 667, 626)):
        h, w = part.shape[:2]
        im[y - h:y, x:x + w] = part
    return im


FIX = {'cheomseongdae': cheomseongdae, 'fortress': fortress, 'turtleship': turtleship, 'market': market, 'library': library}
