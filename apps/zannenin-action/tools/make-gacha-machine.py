"""ガチャ機の絵（満足教幸運ガチャ）の、まわりの白い所と床の影を抜いて、ゲーム用に縮める。2026-12-25 追加。
使い方（apps/zannenin-action で）: python tools/make-gacha-machine.py <もとの絵>
  もとの絵は、ユーザーの物（1254×1254。リポジトリには入れない）。絵柄は変えない（切り抜きと縮小だけ）。
作る物: assets/gacha/machine.webp（縦 900）。つまみの位置（src/gacha-scene.js の KNOB）は、この切り抜きの中の割合で書いてある。
"""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

if len(sys.argv) != 2:
    raise SystemExit(__doc__)
BOX = (265, 32, 985, 1212)  # もとの絵の中の、機械の範囲
im = Image.open(sys.argv[1]).convert('RGB')
a = np.asarray(im).astype(int)
# 外側（端からつながった明るい所。床の影も入る）を抜く。機械のふちは黒か濃い金なので、明るさで分けられる
light = Image.fromarray(np.where((a.min(axis=2) > 92) & (a.max(axis=2) - a.min(axis=2) < 60), 255, 0).astype('uint8')).copy()
for p in ((0, 0), (im.width - 1, 0), (0, im.height - 1), (im.width - 1, im.height - 1)):
    if light.getpixel(p) == 255:
        ImageDraw.floodfill(light, p, 128)
mask = Image.fromarray(np.where(np.asarray(light) == 128, 0, 255).astype('uint8'))
mask = mask.filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
im.putalpha(mask)
out = im.crop(BOX)
h = 900
out = out.resize((round(out.width * h / out.height), h), Image.LANCZOS)
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../assets/gacha/machine.webp')
out.save(dst, quality=86, method=6)
print(out.size, os.path.getsize(dst) // 1024, 'KB')
