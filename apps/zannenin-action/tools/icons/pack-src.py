#!/usr/bin/env python3
"""描き起こしの原本（imagegen/icon-<名前>-<版>/image.png）に仕上げ（粒・塗りムラ取り）をかけ、WebP（劣化なし）で tools/icons/src/<名前>.webp に置く。

使い方（apps/zannenin-action で）: python tools/icons/pack-src.py zan-face-a zan-chibi-b ...
（最後の - のあとが版。どの版を採ったかは、このファイルの下の ADOPTED に書く。引数を省くと、その全部）

仕上げは、リポジトリのルートの tools/art-cleanup の smooth・mid（色面だけ。線は動かさない）。残念院さん・魔法少女の淡いまつ毛を守るため、
どのキャラも主線の処理（line）はかけない。人から届いた絵は、ここを通さない。仕上げた絵は imagegen/cleanup/icons-out/ に残り、
同じ版なら使い回す。CPU を使うので、1枚に 20秒ほどかかる。
"""
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parents[2]
ADOPTED = ['zan-face-a', 'zan-chibi-b', 'mahou-face-a', 'mahou-chibi-a', 'erise-face-b', 'erise-chibi-b',
           'hanabi-face-a', 'hanabi-chibi-a', 'upa-face-a', 'upa-chibi-a']
WORK = ROOT / 'imagegen' / 'cleanup'

for job in sys.argv[1:] or ADOPTED:
    raw, clean = WORK / 'icons-in' / f'{job}.png', WORK / 'icons-out' / f'{job}.png'
    if not clean.exists():
        raw.parent.mkdir(parents=True, exist_ok=True)
        Image.open(ROOT / 'imagegen' / f'icon-{job}' / 'image.png').convert('RGB').save(raw)
        subprocess.run([sys.executable, str(ROOT.parents[1] / 'tools' / 'art-cleanup' / 'cleanup.py'), str(raw), '--out', str(clean.parent),
                        '--mode', 'smooth', '--strength', 'mid'], check=True)
    im = Image.open(clean).convert('RGB')
    out = ROOT / 'tools' / 'icons' / 'src' / f"{job.rsplit('-', 1)[0]}.webp"
    out.parent.mkdir(parents=True, exist_ok=True)
    im.save(out, 'WEBP', lossless=True, method=6)
    if ImageChops.difference(im, Image.open(out).convert('RGB')).getbbox():
        sys.exit(f'{job}: 写しの画素が、仕上げた絵と違う')
    print(out.relative_to(ROOT), f'{out.stat().st_size // 1024}KB')
