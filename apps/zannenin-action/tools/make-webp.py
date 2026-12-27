#!/usr/bin/env python3
"""自機の動きの絵（assets/sprites/<キャラ>/p-*.png）と、敵・ボス・足場・アイテム・からくりの絵（assets/sprites/ の直下）から、公開用の軽い写し（同じ名前の .webp）を作る。

もとの PNG が正で、WebP は写し。PNG を描き直したら、この道具で作り直す（PNG は消さない・変えない）。
絵の形式を変えるだけで、大きさ・色・切り抜きには手を入れない。コマの位置の .json は、そのまま使える。

使い方（apps/zannenin-action で）:
  python tools/make-webp.py niku                       作る（品質95）。src/webp-sheets.js の一覧も書き直す
  python tools/make-webp.py niku --lossless p-idle     その絵だけ、劣化なしで作る（いくつでも並べられる）
  python tools/make-webp.py nike --sharp               全部を、色のにじみを抑えた作り方で作る（--sharp p-idle のように、絵を選んでもよい）
  python tools/make-webp.py stage --sharp --jobs 1     敵・ボス・足場・アイテム・からくり（stage という組の名前で、全部）
  python tools/make-webp.py stage --only e-octo --sharp  その絵だけ作り直す（ほかの絵の写しと一覧は、そのまま）
  python tools/make-webp.py niku --compare             作ってから、PNG と並べた比べ絵を imagegen/webp-compare/ に出す
  python tools/make-webp.py --estimate mahou erise     何も書かずに、替えたときの重さの見込みだけを出す（zannenin＝接頭辞なし）

ゲーム（src/assets.js）と公開の道具（tools/make-site.mjs）は、src/webp-sheets.js の一覧にある絵だけを WebP で扱う。
一覧には、もとの PNG の要約（sha1 の頭）も入る。PNG だけ直して作り直していないと、tools/webp.test.mjs が知らせる。
"""
import argparse
import hashlib
import io
import json
import os
import re
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont, features

ROOT = Path(__file__).resolve().parent.parent
SPRITES = ROOT / 'assets' / 'sprites'
LIST = ROOT / 'src' / 'webp-sheets.js'
OUT = ROOT / 'imagegen' / 'webp-compare'
MARK = 'export const WEBP_SHEETS = '
HEAD = """// WebP で読む絵の一覧（自機の動きの絵と、敵・ボス・足場・アイテム・からくり）。tools/make-webp.py が書く（手で直さない）。ここに無い絵は PNG で読む。
// 絵の接頭辞（characters.js の key・色ちがいの key）→ 絵の名前 → [作り方（品質の数字・'sharp95'＝色のにじみを抑えた品質95・'lossless'）, もとの PNG の要約]
"""


STAGE = 'stage'  # 敵・ボス・足場・アイテム・からくり。残念院さんと同じフォルダ（接頭辞なし）にあり、名前が p- で始まらない絵
# ゲームが画素の色を読んで、形を決めている絵。色が少し動くだけで形が変わるので、いつも劣化なしで作る（tools/webp.test.mjs も見る）
COLOR_READ = {'gimmicks'}  # src/level.js の paintGimmickTile：紫のぬるぬるを、色で抜き出す


def folder(char):
    return SPRITES if char in ('zannenin', STAGE) else SPRITES / char


def key(char):
    """一覧（src/webp-sheets.js）での接頭辞。"""
    return '' if char in ('zannenin', STAGE) else f'{char}/'


def mine(char, name):
    """その組の絵か（残念院さんと stage は、同じ接頭辞を分け合う）。"""
    return name.startswith('p-') != (char == STAGE)


def sheets(char):
    """そのキャラの動きの絵（p-*.png）。stage なら、直下の p- で始まらない絵。"""
    return sorted(f for f in folder(char).glob('*.png') if mine(char, f.stem))


# 色のにじみを抑える作り方（sharp YUV）。ふつうの作り方は、色を2×2画素ごとにまとめるので、暗い面の上の小さな明るい色（AIニケちゃんの
# 「AI」のピンなど）がくすむ。Pillow からは選べないので、サイトの組み立てで使っている Node の sharp（リポジトリの package.json）で作る。
SHARP = """import { createRequire } from 'node:module';
const sharp = createRequire(process.argv[1])('sharp'), a = [];
for await (const c of process.stdin) a.push(c);
process.stdout.write(await sharp(Buffer.concat(a)).webp({ quality: +process.argv[2], alphaQuality: 100, effort: 6, smartSubsample: true }).toBuffer());"""


def encode_sharp(im, quality):
    buf = io.BytesIO()
    im.save(buf, 'PNG', compress_level=1)
    r = subprocess.run(['node', '--input-type=module', '-e', SHARP, str(ROOT / 'package.json'), str(quality)], input=buf.getvalue(), capture_output=True)
    if r.returncode:
        raise RuntimeError('Node の sharp で作れない（リポジトリの直下で npm ci）：' + r.stderr.decode('utf-8', 'replace')[-400:])
    return r.stdout


def encode(im, how):
    if str(how).startswith('sharp'):
        return encode_sharp(im, int(how[5:]))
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


def work(job):
    """1枚ぶん（別のプロセスで動く）。返すのは、もとの重さ・写しの重さ・劣化なしの重さ・一覧に書く中身・表示する行。"""
    char, name, how, estimate, side = job
    f = folder(char) / f'{name}.png'
    raw = f.read_bytes()
    png = Image.open(io.BytesIO(raw)).convert('RGBA')
    out = encode(png, how)
    other = len(encode(png, 'lossless')) if estimate else 0
    got = Image.open(io.BytesIO(out)).convert('RGBA')
    top, p999, mean, alpha = diff(png, got)
    line = (f'{char}/{name}\t{how}\t{len(raw):>8} → {len(out):>8}（{len(out) / len(raw):.0%}）\t'
            f'差 最大{top:.0f} 99.9%の所{p999:.0f} 平均{mean:.2f}\tアルファ {"同じ" if alpha else "ちがう"}')
    if not estimate and side:
        compare(char, name, png, out, [(f'PNG {len(raw) // 1024}KB', png), (f'{how} {len(out) // 1024}KB', got)])
    return dict(name=name, sizes=(len(raw), len(out), other), row=[how, hashlib.sha1(raw).hexdigest()[:10]],
                ok=alpha and got.size == png.size, out=out, line=line)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('chars', nargs='+', help='キャラのフォルダの名前（zannenin は接頭辞なし。色ちがいは erise-2p のように）')
    ap.add_argument('--quality', type=int, default=95)
    ap.add_argument('--lossless', nargs='*', default=[], metavar='絵の名前')
    ap.add_argument('--sharp', nargs='*', metavar='絵の名前', help='色のにじみを抑えて作る（名前を省くと全部）')
    ap.add_argument('--only', nargs='+', metavar='絵の名前', help='この絵だけを作り、ほかの絵の写しと一覧は変えない')
    ap.add_argument('--compare', action='store_true')
    ap.add_argument('--estimate', action='store_true')
    ap.add_argument('--jobs', type=int, default=max(1, (os.cpu_count() or 2) // 2), help='並べて作る数（省くと、CPU の数の半分）')
    a = ap.parse_args()
    print(f'libwebp {features.version("webp")}')
    data = read_list()
    with ProcessPoolExecutor(a.jobs) as pool:
        for char in a.chars:
            names = [f.stem for f in sheets(char)]
            if not names:
                sys.exit(f'{char}：絵（PNG）が無い')
            if a.only:
                if set(a.only) - set(names):
                    sys.exit(f'{char}：--only の名前が無い：{", ".join(sorted(set(a.only) - set(names)))}')
                names = [n for n in names if n in a.only]
            sharp = names if a.sharp == [] else a.sharp or []
            if set(a.lossless + sharp) - set(names):
                sys.exit(f'{char}：--lossless・--sharp の名前が無い：{", ".join(sorted(set(a.lossless + sharp) - set(names)))}')
            how = {n: 'lossless' if n in a.lossless or (char == STAGE and n in COLOR_READ) else f'sharp{a.quality}' if n in sharp else a.quality for n in names}
            done = []
            for r in pool.map(work, [(char, n, how[n], a.estimate, a.compare) for n in names]):
                print(r['line'], flush=True)
                done.append(r)
            total = [sum(r['sizes'][i] for r in done) for i in range(3)]
            print(f'{char}\t合計 {total[0] / 1e6:.2f}MB → {total[1] / 1e6:.2f}MB' + (f'（劣化なしなら {total[2] / 1e6:.2f}MB）' if total[2] else ''), flush=True)
            if a.estimate:
                continue
            bad = [r['name'] for r in done if not r['ok']]
            if bad:
                sys.exit(f'{char}：切り抜き（アルファ）か大きさが、もとの PNG とちがう。{char} は何も書かずに止める：{", ".join(bad)}')
            for r in done:
                (folder(char) / f"{r['name']}.webp").write_bytes(r['out'])
            keep = {n: row for n, row in data.get(key(char), {}).items() if not mine(char, n) or (a.only and n not in names)}
            data[key(char)] = dict(sorted({**keep, **{r['name']: r['row'] for r in done}}.items()))
            write_list(data)


if __name__ == '__main__':
    main()
