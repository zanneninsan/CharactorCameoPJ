#!/usr/bin/env python3
"""残念院さん・魔法少女の描き起こしのアイコンの目もとを、設定画の顔と並べた比べ絵を作る（assets に入れる前の点検）。

使い方（apps/zannenin-action で）: python tools/icons/lash-sheet.py        → _demo/icons/lash.png

左端が設定画、その右が描き起こし（candidate と adopted）。上の段が原本（1コマを 600 画素にそろえた物）、下の段が
配る大きさ（256 画素）にしてから戻した物。どちらも、256 画素の絵から見て約4倍。拡大は tools/face-zoom.py。
見る所：まつ毛・目のふちが髪と同じ白か（黒・茶でふち取られていないか）、下まつ毛が細いか。
合わせて tools/check-lash.py の数え方（黒に近い画素の千分率）も出す。口・手・髪の線も数えるので、設定画の値と比べる目安。
"""
import importlib.util
import subprocess
import sys
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
CELL = 600


def load(path, name):
    spec = importlib.util.spec_from_file_location(name, path)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


icon = load(HERE / 'make-icon-art.py', 'icon')
lash = load(ROOT / 'tools' / 'check-lash.py', 'lash')

# 設定画の、正面の顔の所 [中心x, 中心y, 1辺]
SETTEI = {'zannenin': ('../../content/characters/zannenin/assets/outfit-reference.png', [2518, 610, 1220]),
          'mahou': ('tools/art-refs/mahou-settei.png', [1114, 218, 420])}
# 両目の真ん中（256 画素の絵の中）。頭の大きい絵は、face-zoom.py が顔を自動で見つけられないので、ここに書く
EYES = {'zannenin': [128, 119], 'mahou': [128, 115], 'zan-calm': [138, 112], 'zan-ramen': [126, 112], 'zan-mini-slime': [130, 130],
        'zan-mini-sleep': [128, 115], 'mahou-wink': [128, 115], 'mahou-oh': [127, 115], 'mahou-mini-wand': [132, 108], 'mahou-mini-sleep': [135, 92]}
W, H = 300, 150


def cut(path, box, size):
    cx, cy, s = box
    return Image.open(ROOT / path).convert('RGB').resize((size, size), Image.LANCZOS, box=(cx - s / 2, cy - s / 2, cx + s / 2, cy + s / 2))


def main():
    rows = [r for r in icon.table()['icons'] if r['kind'] == 'draw' and r['char'] in SETTEI and r.get('status', 'candidate') in ('candidate', 'adopted')]
    tmp = ROOT / 'imagegen' / '_preview'
    tmp.mkdir(parents=True, exist_ok=True)
    cols = 1 + max(sum(r['char'] == c for r in rows) for c in SETTEI)
    big, small = (Image.new('RGB', (cols * CELL, len(SETTEI) * CELL), '#2a2530') for _ in range(2))
    boxes = []
    for y, (char, (path, box)) in enumerate(SETTEI.items()):
        cells = [(char, path, box)] + [(r['id'], r['src'], r['box']) for r in rows if r['char'] == char]
        for x, (name, src, b) in enumerate(cells):
            im = cut(src, b, CELL)
            at = (x * CELL, y * CELL)
            big.paste(im, at)
            small.paste(cut(src, b, 256).resize((CELL, CELL), Image.LANCZOS), at)
            if name not in EYES:
                sys.exit(f'{name}: EYES に、両目の真ん中を足す')
            eye = EYES[name]
            boxes += ['--box', f'{y * cols + x + 1}:{round(eye[0] * CELL / 256 - W / 2)},{round(eye[1] * CELL / 256 - H / 2)}']
            print(f"{y * cols + x + 1:2d} {name}{'（設定画）' if name == char else ''}: {lash.frame_score(im) or 0:.1f}")
    big.save(tmp / 'lash-src.png')
    small.save(tmp / 'lash-256.png')
    subprocess.run([sys.executable, 'tools/face-zoom.py', '--cols', str(cols), '--rows', str(len(SETTEI)), '--zoom', '2', '--w', str(W), '--h', str(H),
                    '--out', '_demo/icons/lash.png', *boxes, f'src={tmp}/lash-src.png', f'256={tmp}/lash-256.png'], cwd=ROOT, check=True)


if __name__ == '__main__':
    main()
