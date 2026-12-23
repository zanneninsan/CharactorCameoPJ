#!/usr/bin/env python3
"""残念院さんの動きの絵で、まつ毛（目のふちの線）が黒くなっていないかを測る。

残念院さんのまつ毛は髪と同じ白（細いグレーの輪郭）。画像生成は放っておくと黒い線で描く
（2026-12-23 ユーザーの指摘：「残念院さんのまつ毛は髪色と一緒だよ。黒になっちゃってない？」）。

測り方：切り出し済みのシート（<名前>.png と <名前>.json）のコマごとに、顔の中
（肌色にかこまれた所）にある「黒に近い画素」を数え、肌の画素数で割る（千分率）。
瞳孔・口・眉の線も少し入るので 0 にはならない。黒いまつ毛の線があると、はっきり大きくなる。

    python tools/check-lash.py                      残念院さん（通常版・魔法少女）の全シート
    python tools/check-lash.py assets/sprites/mahou  フォルダを指定
    python tools/check-lash.py --limit 12           合否の線を変える（既定は下の LIMIT）
    python tools/check-lash.py --frames             コマごとの数字も出す

合否：シートの中央値が LIMIT を超えたら NG（終了コード 1）。測れなかったシート（絵やコマの JSON が無い・
顔が見つからない）があるとき、1枚も測れなかったときも、終了コード 1。
数字は目安で、絵を見る代わりにはならない。NG のシートと、線に近いシートは顔を拡大して見る。
"""
import argparse
import glob
import json
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

LIMIT = 16.0          # 千分率。2026-12-23 の描き直しの前後で決めた（README「まつ毛の色を点検する」）
DARK = 96            # これより暗い（輝度）画素を「黒に近い」と数える
NEAR = 15            # まわり (2*NEAR+1) 画素四方を見る
SKIN_SHARE = 0.38    # まわりの肌色の割合がこれ以上なら「顔の中」

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DEFAULT_DIRS = ['assets/sprites', 'assets/sprites/mahou']
# 自機のシートだけを見る（敵・ボス・小物は見ない）
PREFIX = 'p-'


def rel(f):
    try:
        return os.path.relpath(f, ROOT).replace(os.sep, '/')
    except ValueError:      # 別のドライブ
        return f.replace(os.sep, '/')


def frame_score(cell):
    a = np.asarray(cell.convert('RGBA')).astype(np.int32)
    r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    solid = al > 160
    skin = solid & (r > 222) & (g > 185) & (g < 242) & (b > 165) & (b < 236) & (r - g > 8) & (r - b > 14)
    n_skin = int(skin.sum())
    if n_skin < 400:
        return None
    luma = (r * 299 + g * 587 + b * 114) // 1000
    sat = a[..., :3].max(axis=2) - a[..., :3].min(axis=2)
    dark = solid & (luma < DARK) & (sat < 60)
    share = ndimage.uniform_filter(skin.astype(np.float32), size=2 * NEAR + 1, mode='constant')
    inner = dark & (share >= SKIN_SHARE)
    # 顔は上のほうにある。脚のあいだの線・指の線を数えないよう、肌のいちばん大きいかたまり
    # （閉じて穴を埋めたもの）のうち、上にあるものだけを見る。
    closed = ndimage.binary_closing(skin, structure=np.ones((9, 9), bool), iterations=2)
    lab, n = ndimage.label(closed)
    if n == 0:
        return None
    sizes = ndimage.sum(closed, lab, index=range(1, n + 1))
    tops = [sl[0].start for sl in ndimage.find_objects(lab)]
    big = [i for i in range(n) if sizes[i] >= 0.25 * sizes.max()]
    face = min(big, key=lambda i: tops[i]) + 1
    region = ndimage.binary_dilation(lab == face, structure=np.ones((5, 5), bool), iterations=2)
    hit = int((inner & region).sum())
    base = int((skin & region).sum())
    if base < 400:
        return None
    return 1000.0 * hit / base


def sheet_scores(png):
    meta = json.load(open(os.path.splitext(png)[0] + '.json', encoding='utf-8'))
    im = Image.open(png)
    cw, ch, cols, n = meta['cw'], meta['ch'], meta['cols'], meta['n']
    out = []
    for i in range(n):
        x, y = (i % cols) * cw, (i // cols) * ch
        out.append(frame_score(im.crop((x, y, x + cw, y + ch))))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('paths', nargs='*')
    ap.add_argument('--limit', type=float, default=LIMIT)
    ap.add_argument('--frames', action='store_true')
    args = ap.parse_args()
    paths = args.paths or [os.path.join(ROOT, d) for d in DEFAULT_DIRS]
    files = []
    for p in paths:
        if os.path.isdir(p):
            files += sorted(glob.glob(os.path.join(p, PREFIX + '*.png')))
        else:
            files.append(p)
    bad = 0
    seen = 0
    unseen = []
    for f in files:
        meta = os.path.splitext(f)[0] + '.json'
        if not os.path.exists(f) or not os.path.exists(meta):
            # 名前を指定されたのに測れないものを、黙って通さない
            unseen.append(f'{rel(f)}（{"絵が無い" if not os.path.exists(f) else "コマの JSON が無い"}）')
            continue
        sc = sheet_scores(f)
        vals = [s for s in sc if s is not None]
        if not vals:
            unseen.append(f'{rel(f)}（顔が見つからない）')
            continue
        seen += 1
        med = float(np.median(vals))
        ng = med > args.limit
        bad += ng
        name = rel(f)
        line = f'{"NG" if ng else "ok"}  {name}: 中央値 {med:.1f}  最大 {max(vals):.1f}'
        if args.frames:
            line += '  [' + ' '.join('--' if s is None else f'{s:.0f}' for s in sc) + ']'
        print(line)
    for u in unseen:
        print(f'--  {u}')
    tail = []
    if bad:
        tail.append(f'NG {bad} 枚。')
    if unseen:
        tail.append(f'測れなかったもの {len(unseen)} 枚（未確認）。')
    if not seen:
        tail.append('1枚も測っていない。')
    print(f'まつ毛の黒さ：{seen} 枚を測った。線は {args.limit}（千分率）。' + (''.join(tail) or 'だめな所は無い。'))
    sys.exit(1 if (bad or unseen or not seen) else 0)


if __name__ == '__main__':
    main()
