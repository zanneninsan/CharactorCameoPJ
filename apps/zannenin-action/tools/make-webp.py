#!/usr/bin/env python3
"""自機の動きの絵（assets/sprites/<キャラ>/*.png）から、公開用の軽い写し（同じ名前の .webp）を作る。

もとの PNG が正で、WebP は写し。PNG を描き直したら、この道具で作り直す（PNG は消さない・変えない）。
絵の形式を変えるだけで、大きさ・色・切り抜きには手を入れない。コマの位置の .json は、そのまま使える。

使い方（apps/zannenin-action で）:
  python tools/make-webp.py niku                       作る（品質95）。src/webp-sheets.js の一覧も書き直す
  python tools/make-webp.py niku --lossless p-idle     その絵だけ、劣化なしで作る（いくつでも並べられる）
  python tools/make-webp.py niku --compare             作ってから、PNG と並べた比べ絵を imagegen/webp-compare/ に出す
  python tools/make-webp.py --estimate mahou erise     何も書かずに、替えたときの重さの見込みだけを出す（zannenin＝接頭辞なし）

ゲーム（src/assets.js）と公開の道具（tools/make-site.mjs）は、src/webp-sheets.js の一覧にある絵だけを WebP で扱う。
一覧には、もとの PNG の要約（sha1 の頭）も入る。PNG だけ直して作り直していないと、tools/webp.test.mjs が知らせる。
"""
import argparse
import hashlib
import io
import json
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont, features

ROOT = Path(__file__).resolve().parent.parent
SPRITES = ROOT / 'assets' / 'sprites'
LIST = ROOT / 'src' / 'webp-sheets.js'
OUT = ROOT / 'imagegen' / 'webp-compare'
MARK = 'export const WEBP_SHEETS = '
HEAD = """// WebP で読む動きの絵の一覧。tools/make-webp.py が書く（手で直さない）。ここに無い絵は PNG で読む。
// 絵の接頭辞（characters.js の key・色ちがいの key）→ 絵の名前 → [作り方（品質の数字か 'lossless'）, もとの PNG の要約]
"""


def folder(char):
    return SPRITES if char == 'zannenin' else SPRITES / char


def sheets(char):
    """そのキャラの動きの絵（p-*.png）。"""
    return sorted(folder(char).glob('p-*.png'))


def encode(im, how):
    buf = io.BytesIO()
    # exact：透明な画素の色も保つ（縮めて描くときに、ふちへにじむ色が変わらないように）。method=6：いちばん小さくなる作り方
    opt = {'lossless': True, 'quality': 100} if how == 'lossless' else {'quality': how, 'alpha_quality': 100}
    im.save(buf, 'WEBP', method=6, exact=True, **opt)
    return buf.getvalue()


def diff(a, b):
    """見える差（不透明度を掛けた色の差。0〜255）：いちばん大きい所、99.9% の所、平均。それと、アルファが同じか。"""
    x, y = np.asarray(a, np.float32), np.asarray(b, np.float32)
    d = np.abs(x[..., :3] * x[..., 3:] - y[..., :3] * y[..., 3:]).max(-1)[x[..., 3] > 0] / 255
    return float(d.max()), float(np.percentile(d, 99.9)), float(d.mean()), bool((x[..., 3] == y[..., 3]).all())


def read_list():
    if not LIST.exists():
        return {}
    return json.loads(re.search(re.escape(MARK) + r'(\{.*\});', LIST.read_text('utf-8'), re.S).group(1))


def write_list(data):
    body = json.dumps(dict(sorted(data.items())), ensure_ascii=False, indent=2)
    body = re.sub(r'\[\s+([^\[\]]+?),\s+([^\[\]]+?)\s+\]', r'[\1, \2]', body)
    LIST.write_text(f'{HEAD}{MARK}{body};\n', 'utf-8', newline='\n')


def on(im, bg):
    c = Image.new('RGBA', im.size, bg)
    c.alpha_composite(im)
    return c.convert('RGB')


def compare(char, name, png, webp, kinds, zoom=3):
    """1枚ぶんの比べ絵。コマを2つ選び、頭のまわり・体のまん中・足もとを拡大して、PNG と WebP を並べる。明るい面と暗い面。"""
    meta = json.loads((folder(char) / f'{name}.json').read_text('utf-8'))
    size, cells = 150, []
    for i in (0, min(meta['n'] - 1, meta['n'] // 2 + 1)):
        b = meta['bbox'][i]
        ox, oy = i % meta['cols'] * meta['cw'], i // meta['cols'] * meta['ch']
        cx = ox + b['x'] + b['w'] // 2
        for cy in (oy + b['y'] + 70, oy + b['y'] + b['h'] // 2, oy + b['y'] + b['h'] - 65):
            x = max(0, min(png.width - size, cx - size // 2))
            cells.append((x, max(0, min(png.height - size, cy - size // 2))))
    font = ImageFont.load_default(20)
    w = size * zoom
    for tone, bg in (('light', (238, 240, 246, 255)), ('dark', (24, 20, 34, 255))):
        im = Image.new('RGB', (len(cells) * (w + 6), len(kinds) * (w + 34)), (90, 90, 90))
        d = ImageDraw.Draw(im)
        for r, (label, src) in enumerate(kinds):
            flat = on(src, bg)
            d.text((8, r * (w + 34) + 5), f'{char}/{name}  {label}', fill=(255, 255, 255), font=font)
            for c, (x, y) in enumerate(cells):
                part = flat.crop((x, y, x + size, y + size)).resize((w, w), Image.LANCZOS)
                im.paste(part, (c * (w + 6), r * (w + 34) + 32))
        OUT.mkdir(parents=True, exist_ok=True)
        im.save(OUT / f'compare-{char}-{name}-{tone}.png')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('chars', nargs='+', help='キャラのフォルダの名前（zannenin は接頭辞なし）')
    ap.add_argument('--quality', type=int, default=95)
    ap.add_argument('--lossless', nargs='*', default=[], metavar='絵の名前')
    ap.add_argument('--compare', action='store_true')
    ap.add_argument('--estimate', action='store_true')
    a = ap.parse_args()
    print(f'libwebp {features.version("webp")}')
    data = read_list()
    for char in a.chars:
        files = sheets(char)
        names = [f.stem for f in files]
        if not files:
            sys.exit(f'{char}：動きの絵（p-*.png）が無い')
        if set(a.lossless) - set(names):
            sys.exit(f'{char}：--lossless の名前が無い：{", ".join(sorted(set(a.lossless) - set(names)))}')
        total, rows = [0, 0, 0], {}
        for f in files:
            raw = f.read_bytes()
            png = Image.open(io.BytesIO(raw)).convert('RGBA')
            how = 'lossless' if f.stem in a.lossless else a.quality
            out = encode(png, how)
            other = encode(png, 'lossless') if a.estimate or a.compare else b''
            got = Image.open(io.BytesIO(out)).convert('RGBA')
            top, p999, mean, alpha = diff(png, got)
            print(f'{char}/{f.stem}\t{how}\t{len(raw):>8} → {len(out):>8}（{len(out) / len(raw):.0%}）\t'
                  f'差 最大{top:.0f} 99.9%の所{p999:.0f} 平均{mean:.2f}\tアルファ {"同じ" if alpha else "ちがう"}')
            total = [total[0] + len(raw), total[1] + len(out), total[2] + len(other)]
            if a.estimate:
                continue
            if not alpha or got.size != png.size:
                sys.exit(f'{char}/{f.stem}：切り抜き（アルファ）か大きさが、もとの PNG とちがう。書かずに止める')
            f.with_suffix('.webp').write_bytes(out)
            rows[f.stem] = [how, hashlib.sha1(raw).hexdigest()[:10]]
            if a.compare:
                compare(char, f.stem, png, out, [(f'PNG {len(raw) // 1024}KB', png), (f'{how} {len(out) // 1024}KB', got),
                                                 (f'lossless {len(other) // 1024}KB', Image.open(io.BytesIO(other)).convert('RGBA'))])
        print(f'{char}\t合計 {total[0] / 1e6:.2f}MB → {total[1] / 1e6:.2f}MB' + (f'（劣化なしなら {total[2] / 1e6:.2f}MB）' if total[2] else ''))
        if rows:
            data['' if char == 'zannenin' else f'{char}/'] = rows
    if not a.estimate:
        write_list(data)


if __name__ == '__main__':
    main()
