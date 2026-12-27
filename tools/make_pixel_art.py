"""원본 이미지를 13색 도트 그림으로 바꿔 game/img에 저장한다.

사용: pip install pillow numpy scipy && python tools/make_pixel_art.py
화면에서는 도트 하나를 2px로 확대해 보여 준다.
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'game' / 'img'
PALETTE = ['#08090d', '#12151c', '#1f2631', '#33404d', '#566571', '#8b9693', '#d8d0b8',
           '#2c1a1b', '#5a3029', '#99614a', '#d9a37c', '#b3261c', '#e59a3c']
RGB = np.array([[int(h[i:i + 2], 16) for i in (1, 3, 5)] for h in PALETTE], float)
BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16 - .47


def lab(rgb):
    c = rgb / 255
    c = np.where(c > .04045, ((c + .055) / 1.055) ** 2.4, c / 12.92)
    m = np.array([[.4124, .3576, .1805], [.2126, .7152, .0722], [.0193, .1192, .9505]])
    x = c @ m.T / np.array([.9505, 1, 1.089])
    f = np.where(x > .008856, np.cbrt(x), 7.787 * x + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def pixelate(im, width, gamma=.62, dither=12, saturation=1.25, gain=1.0):
    im = im.convert('RGBA').resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    alpha = np.asarray(im)[..., 3]
    rgb = ImageEnhance.Color(im.convert('RGB').filter(ImageFilter.UnsharpMask(1, 90, 0))).enhance(saturation)
    x = np.clip(((np.asarray(rgb) / 255) ** gamma - .5) * 1.1 + .5, 0, 1) * 255 * gain
    v = lab(x)
    h, w = v.shape[:2]
    v[..., 0] += np.tile(BAYER, (h // 4 + 1, w // 4 + 1))[:h, :w] * dither
    near = (((v[:, :, None] - lab(RGB)) ** 2) * [1, .8, .8]).sum(-1).argmin(-1)
    return Image.fromarray(np.dstack([RGB[near], np.where(alpha > 140, 255, 0)]).astype('uint8'), 'RGBA')


def cutout(name):
    """그림에 함께 그려진 체크무늬 배경을 지운다."""
    im = Image.open(ROOT / (name if name.endswith('.jpg') else f'{name}.png')).convert('RGB')
    a = np.asarray(im).astype(int)
    light = (a.min(2) > 218) & (a.max(2) - a.min(2) < 14)
    label, count = nd.label(light)
    edge = set(label[0]) | set(label[:, 0]) | set(label[:, -1])
    size = nd.sum(light, label, range(count + 1))
    back = np.isin(label, [i for i in range(1, count + 1) if i in edge or size[i] > 1500])
    im.putalpha(Image.fromarray((~nd.binary_dilation(back, iterations=6) * 255).astype('uint8')))
    return im


def save(im, name):
    im.quantize(32).save(OUT / f'{name}.png', optimize=True) if im.getextrema()[3][0] == 255 else im.save(OUT / f'{name}.png', optimize=True)


def shadow(im):
    a = np.asarray(im).copy()
    rim = (a[..., 3] > 0) & ~nd.binary_erosion(a[..., 3] > 0, iterations=1, border_value=1)
    a[..., :3] = RGB[1]
    a[rim, :3] = RGB[4]
    return Image.fromarray(a, 'RGBA')


def room(name, box, gamma=.5, gain=1.0, width=195):
    return pixelate(Image.open(ROOT / f'{name}.png').convert('RGB').crop(box), width, gamma, gain=gain)


PEOPLE = {'nt': ('seo_yoonjae', 512, 290), 'nf': ('jung_harin', 580, 290), 'sj': ('park_seyeon', 590, 335), 'sp': ('kim_dohyun', 400, 265),
          # 플레이어가 고르는 기본 캐릭터
          'm': ('assets/generated/characters/player_man.jpg', 525, 325), 'w': ('assets/generated/characters/player_woman.jpg', 505, 325)}

if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for key, (name, cx, cy) in PEOPLE.items():
        im = cutout(name)
        # 새 원본은 밝은 편이라 기존 인물과 어울리게 어둡고 진하게 바꾼다.
        tone = {'gamma': .85, 'saturation': 1.25} if key in 'mw' else {}
        half = 235 if key in 'mw' else 170
        big = pixelate(im.crop((0, 0, 1024, 820)), 195, **tone)
        near = im.crop((cx - 300, cy - 270, cx + 300, cy + 330))
        save(big, f'{key}-l')
        save(pixelate(near, 96, **tone), f'{key}-s')
        save(pixelate(near, 96, gain=.42, **tone), f'{key}-s-dim')
        save(pixelate(im.crop((cx - half, cy + 150 - half * 2 + (half - 170), cx + half, cy + 150 + (half - 170))), 24, dither=5, **tone), f'{key}-i')
        if key == 'nt':
            save(shadow(big), 'x-l')
            save(shadow(pixelate(near, 96)), 'x-s')
            save(shadow(pixelate(near, 96)), 'x-s-dim')
            save(shadow(pixelate(near, 24)), 'x-i')
    save(room('location_elder_council_exterior', (508, 0, 1188, 941), .52), 'home')
    hall = Image.open(ROOT / 'bg_archive_room.png').convert('RGB').crop((560, 40, 1460, 760))
    hall = ImageEnhance.Brightness(hall).enhance(.8).convert('RGBA')
    host = cutout('elliot_cartein')
    host = host.crop((0, 0, 1024, 819)).resize((900, 720), Image.LANCZOS)
    hall.alpha_composite(host)
    save(pixelate(hall, 195, .56), 'host')
    save(room('bg_archive_room', (560, 40, 1460, 760), .5, .75), 'archive')
    save(room('location_elder_council_exterior', (380, 120, 1300, 700), .5, .7), 'gate')
