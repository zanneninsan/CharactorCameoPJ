#!/usr/bin/env python3
"""描き起こしの原本（imagegen/icon-<名前>-<版>/image.png）を、画素を変えずに WebP（劣化なし）へ写して tools/icons/src/<名前>.webp に置く。

使い方（apps/zannenin-action で）: python tools/icons/pack-src.py zan-face-a zan-chibi-b ...
（最後の - のあとが版。どの版を採ったかは、このファイルの下の ADOPTED に書く）
"""
import sys
from pathlib import Path

from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parents[2]
ADOPTED = ['zan-face-a', 'zan-chibi-b', 'mahou-face-a', 'mahou-chibi-a', 'erise-face-a', 'erise-chibi-a',
           'hanabi-face-a', 'hanabi-chibi-a', 'upa-face-a', 'upa-chibi-a']

for job in sys.argv[1:] or ADOPTED:
    im = Image.open(ROOT / 'imagegen' / f'icon-{job}' / 'image.png').convert('RGB')
    out = ROOT / 'tools' / 'icons' / 'src' / f"{job.rsplit('-', 1)[0]}.webp"
    im.save(out, 'WEBP', lossless=True, method=6)
    if ImageChops.difference(im, Image.open(out).convert('RGB')).getbbox():
        sys.exit(f'{job}: 写しの画素が、もとと違う')
    print(out.relative_to(ROOT), f'{out.stat().st_size // 1024}KB')
