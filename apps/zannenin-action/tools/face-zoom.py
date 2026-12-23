#!/usr/bin/env python
"""コマ割りシート（緑の背景の原本）の、目のまわりだけを拡大して並べる。

目のふち・まつ毛の色や、表情の違いは、シート全体を眺めても分からない。
同じシートの版ちがい（直す前・直した後・作り直した案）を上下に並べて見るための道具。
絵には手を入れない（切り出して拡大するだけ）。

使い方（apps/zannenin-action で）:
  python tools/face-zoom.py --cols 4 --rows 2 --out imagegen/_preview/zoom-p-move.png \
      before=imagegen/p-move-a/image.png after=imagegen/lash-p-move-b/image.png

  - 「名前=パス」を上から並べる順に書く（名前は半角の英数字。絵の左に、頭の5文字が入る）。
    1つ目の画像で顔の位置を決め、ほかの画像も同じ場所を切り出す
    （大きさが違う画像は、1つ目の大きさに合わせてから切る）
  - 顔は、肌色のかたまりの上のほうから探す（肌の色が大きく違うキャラクターでは --box で場所を直に渡す）
  - --zoom 倍率（既定 4）、--w --h 切り出す範囲（原本の画素。既定 100×56）
  - --box "コマ番号:x,y"（コマ番号は、絵に出る番号と同じで1から。そのコマの切り出しの左上を、
    コマの左上からの画素で指定。何度でも書ける）
"""
import argparse
import os
import sys

import numpy as np
from PIL import Image, ImageDraw


def find_face(cell, w, h):
    c = cell.astype(int)
    skin = ((c[..., 0] > 232) & (c[..., 1] > 195) & (c[..., 1] < 238) & (c[..., 2] > 185) & (c[..., 2] < 232)
            & (c[..., 0] - c[..., 2] > 12))
    ys, xs = np.nonzero(skin)
    if len(ys) < 200:
        return None
    top = np.percentile(ys, 4)
    sel = (ys >= top) & (ys < top + 70)
    cx = np.median(xs[sel])
    cy = top + 38
    H, W = cell.shape[:2]
    return int(max(0, min(W - w, cx - w / 2))), int(max(0, min(H - h, cy - h / 2)))


def main():
    ap = argparse.ArgumentParser(description='コマ割りシートの目のまわりを拡大して並べる')
    ap.add_argument('images', nargs='+', help='名前=パス（上から並べる順）')
    ap.add_argument('--cols', type=int, required=True)
    ap.add_argument('--rows', type=int, required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--zoom', type=int, default=4)
    ap.add_argument('--w', type=int, default=100)
    ap.add_argument('--h', type=int, default=56)
    ap.add_argument('--box', action='append', default=[], help='コマ番号:x,y')
    a = ap.parse_args()

    ims, labels = [], []
    for spec in a.images:
        if '=' not in spec:
            sys.exit(f'「名前=パス」の形で書く: {spec}')
        label, path = spec.split('=', 1)
        if not os.path.exists(path):
            sys.exit(f'画像が無い: {path}')
        im = Image.open(path).convert('RGB')
        if ims and im.size != ims[0].size:
            im = im.resize(ims[0].size, Image.LANCZOS)
        ims.append(im)
        labels.append(label)
    fixed = {}
    for b in a.box:
        try:
            i, xy = b.split(':')
            x, y = (int(v) for v in xy.split(','))
            i = int(i)
        except ValueError:
            sys.exit(f'--box は「コマ番号:x,y」の形で書く: {b}')
        if not 1 <= i <= a.cols * a.rows:
            sys.exit(f'--box のコマ番号は 1〜{a.cols * a.rows}: {b}')
        fixed[i - 1] = (x, y)

    base = np.asarray(ims[0])
    n = a.cols * a.rows
    cw, ch = ims[0].size[0] / a.cols, ims[0].size[1] / a.rows
    Z, CW, CH = a.zoom, a.w, a.h
    per = (n + 1) // 2 if n > 4 else n
    blocks = (n + per - 1) // per
    blockh = len(ims) * (CH * Z + 3) + 12
    sheet = Image.new('RGB', (per * (CW * Z + 3) + 40, blockh * blocks), (50, 50, 50))
    d = ImageDraw.Draw(sheet)
    missing = []
    for i in range(n):
        x0, y0 = int((i % a.cols) * cw), int((i // a.cols) * ch)
        x1, y1 = int(x0 + cw), int(y0 + ch)
        pos = fixed.get(i) or find_face(base[y0:y1, x0:x1], CW, CH)
        if pos is not None:      # 切り出しがコマの外へ出ないようにする
            pos = (max(0, min(x1 - x0 - CW, pos[0])), max(0, min(y1 - y0 - CH, pos[1])))
        blk, j = divmod(i, per)
        ox, oy = 40 + j * (CW * Z + 3), blk * blockh + 12
        d.text((ox + 4, oy - 12), f'{i + 1}', fill=(255, 255, 0))
        if pos is None:
            missing.append(i + 1)
            continue
        bx, by = x0 + pos[0], y0 + pos[1]
        for k, im in enumerate(ims):
            t = im.crop((bx, by, bx + CW, by + CH)).resize((CW * Z, CH * Z), Image.LANCZOS)
            sheet.paste(t, (ox, oy + k * (CH * Z + 3)))
            if j == 0:
                d.text((4, oy + k * (CH * Z + 3) + CH * Z // 2), labels[k][:5], fill=(255, 255, 0))
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    sheet.save(a.out)
    print(f'{a.out} {sheet.size[0]}x{sheet.size[1]} 行={"/".join(labels)}')
    if missing:
        print(f'顔が見つからなかったコマ: {missing}（--box で場所を渡す）')


if __name__ == '__main__':
    main()
