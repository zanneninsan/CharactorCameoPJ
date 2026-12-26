#!/usr/bin/env python3
"""読み込み画面のひとこと（index.html の #load の .say）を、書体の輪郭から線の絵（SVG のパス）にする。

使い方: python tools/loading-words.py [文]     → index.html の <path class="say"> を書きかえ、大きさを出す（README「読み込み画面」）
書体のファイル（1.1MB）が届く前から字を出すため。点は、画面で見分けがつかない所まで間引く（大きさの上限は tools/loading.test.mjs）。
"""
import math
import os
import re
import sys
import zlib

from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UNIT, TOL, ADVANCE = 78, 0.8, 1.115  # 1文字の大きさ（画面では 26。その3倍の細かさで持つ）・間引く幅・字送り


def contours(gs, name):
    pen = DecomposingRecordingPen(gs)
    gs[name].draw(pen)
    cur = []
    for op, a in pen.value:
        if op == 'moveTo':
            cur = [a[0]]
        elif op == 'lineTo':
            cur.append(a[0])
        elif op == 'qCurveTo':
            p0, off, end = cur[-1], a[:-1], a[-1]
            for i, q in enumerate(off):
                e = end if i == len(off) - 1 else ((q[0] + off[i + 1][0]) / 2, (q[1] + off[i + 1][1]) / 2)
                for k in range(1, 9):
                    t = k / 8
                    cur.append(tuple((1 - t) ** 2 * p0[j] + 2 * t * (1 - t) * q[j] + t * t * e[j] for j in (0, 1)))
                p0 = e
        elif op in ('closePath', 'endPath'):
            yield cur


def thin(p, tol):
    """直線からのずれが tol より小さい点を捨てる"""
    if len(p) < 3:
        return p
    (ax, ay), (bx, by) = p[0], p[-1]
    n = math.hypot(bx - ax, by - ay) or 1
    far, i = max((abs((x - ax) * (by - ay) - (y - ay) * (bx - ax)) / n, k) for k, (x, y) in enumerate(p[1:-1], 1))
    return [p[0], p[-1]] if far <= tol else thin(p[:i + 1], tol)[:-1] + thin(p[i:], tol)


def outline(text):
    font = TTFont(os.path.join(ROOT, 'fonts-src', 'KaiseiTokumin-ExtraBold.ttf'))
    gs, cmap, s = font.getGlyphSet(), font.getBestCmap(), UNIT / font['head'].unitsPerEm
    left, d = -((len(text) - 1) * ADVANCE + 1) * UNIT / 2, ''  # まん中を 0 にする
    if text[-1] in '。、':
        left += UNIT * 0.3  # 終わりの句点の右の空きのぶん
    for c in text:
        for ct in contours(gs, cmap[ord(c)]):
            pts = [(x * s + left, -y * s) for x, y in ct]
            m = max(range(len(pts)), key=lambda i: math.dist(pts[0], pts[i]))
            r = []
            for x, y in thin(pts[:m + 1], TOL)[:-1] + thin(pts[m:] + pts[:1], TOL)[:-1]:
                v = (round(x), round(y))
                if not r or r[-1] != v:
                    r.append(v)
            if len(r) > 2:
                nums = [n for a, b in zip(r, r[1:]) for n in (b[0] - a[0], b[1] - a[1])]
                d += 'M%d %dl' % r[0] + ''.join(('' if not i or n < 0 else ' ') + str(n) for i, n in enumerate(nums)) + 'z'
        left += UNIT * ADVANCE
    return d


if __name__ == '__main__':
    if len(sys.argv) > 2 or (len(sys.argv) > 1 and sys.argv[1].startswith('-')):
        raise SystemExit(__doc__)  # --help などを、文と取りちがえて書きこまない
    page = os.path.join(ROOT, 'index.html')
    with open(page, encoding='utf-8', newline='') as fh:
        html = fh.read()
    text = sys.argv[1] if len(sys.argv) > 1 else re.search(r'data-say="([^"]*)"', html).group(1)
    d = outline(text)
    html, n = re.subn(r'data-say="[^"]*" d="[^"]*"', lambda _: f'data-say="{text}" d="{d}"', html)
    if n != 1:
        raise SystemExit('index.html に data-say="…" d="…" が無い')
    with open(page, 'w', encoding='utf-8', newline='') as fh:
        fh.write(html)
    print(f'「{text}」 {len(d)} 字、縮めて {len(zlib.compress(d.encode(), 9))} バイト')
