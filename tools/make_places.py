"""꾸미기 배경의 원본(assets/generated/places)을 도트 그림으로 바꿔 game/img/place에 저장한다.

사용: pip install pillow numpy opencv-python-headless && python tools/make_places.py
첫 화면(390 x 540)에 맞춰 가운데를 자르고, 도트 하나를 2px로 보여 주도록 195 x 270으로 줄인다.
고증에 맞지 않는 부분은 fix_places.py가 고친다. 원본은 그대로 둔다.
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
from fix_places import FIX

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'game/img/place'
OUT.mkdir(parents=True, exist_ok=True)
# 가운데가 아닌 곳을 보여 줄 그림: 중심 x (원본 1024 기준)
CENTER = {}
for path in sorted((ROOT / 'assets/generated/places').glob('*.jpg')):
    im = Image.open(path).convert('RGB')
    if path.stem in FIX:
        im = Image.fromarray(FIX[path.stem](np.array(im)))
    w = round(im.height * 390 / 540)
    x = min(max(CENTER.get(path.stem, im.width // 2) - w // 2, 0), im.width - w)
    im = im.crop((x, 0, x + w, im.height)).resize((195, 270), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1, 60, 0))
    im.quantize(64, dither=Image.Dither.NONE).save(OUT / f'{path.stem}.png', optimize=True)
